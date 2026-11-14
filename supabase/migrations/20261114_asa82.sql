-- Save-only OAuth/MCP prototype. Does NOT enable Supabase's OAuth server.
-- All RPCs/tables below are service-role only. No third-party Supabase JWTs.
begin;
alter table public.cards add column if not exists import_source text;
alter table public.cards add column if not exists import_metadata jsonb;

create table if not exists public.mcp_authorizations (
 id uuid primary key,
 challenge text not null check(challenge ~ '^[A-Za-z0-9_-]{43}$'),
 state text not null check(length(state) between 1 and 1024),
 resource text not null check(length(resource) between 1 and 500),
 user_id uuid references auth.users(id) on delete cascade,
 code_hash text unique,
 status text not null default 'pending' check(status in ('pending','approved','denied','exchanged')),
 created_at timestamptz not null default now(),
 expires_at timestamptz not null default now()+interval '10 minutes'
);
create table if not exists public.mcp_tokens (
 token_hash text primary key check(token_hash ~ '^[a-f0-9]{64}$'),
 user_id uuid not null references auth.users(id) on delete cascade,
 resource text not null,
 created_at timestamptz not null default now(),
 expires_at timestamptz not null default now()+interval '1 hour'
);
create table if not exists public.mcp_receipts (
 user_id uuid not null references auth.users(id) on delete cascade,
 fingerprint text not null,
 card_id uuid references public.cards(id) on delete set null,
 created_at timestamptz not null default now(),
 primary key(user_id,fingerprint)
);
create index if not exists mcp_receipts_owner_time on public.mcp_receipts(user_id,created_at);
alter table public.mcp_authorizations enable row level security;
alter table public.mcp_tokens enable row level security;
alter table public.mcp_receipts enable row level security;
revoke all on public.mcp_authorizations,public.mcp_tokens,public.mcp_receipts from public,anon,authenticated;
grant all on public.mcp_authorizations,public.mcp_tokens,public.mcp_receipts to service_role;

create or replace function public.speakrecall_mcp_begin(p_id uuid,p_challenge text,p_state text,p_resource text)
returns jsonb language plpgsql security definer set search_path='' as $$
begin
 perform pg_advisory_xact_lock(820001);
 delete from public.mcp_authorizations where expires_at < now();
 delete from public.mcp_tokens where expires_at < now();
 -- Shared cap across all workers; prevents unbounded unauthenticated requests.
 if (select count(*) from public.mcp_authorizations where created_at>now()-interval '1 minute')>=30
 or (select count(*) from public.mcp_authorizations)>=300 then
  return jsonb_build_object('status','rate_limited');
 end if;
 insert into public.mcp_authorizations(id,challenge,state,resource) values(p_id,p_challenge,p_state,p_resource);
 return jsonb_build_object('status','pending','id',p_id);
end $$;

create or replace function public.speakrecall_mcp_details(p_id uuid)
returns jsonb language sql security definer set search_path='' as $$
 select jsonb_build_object('status',coalesce((select 'pending' from public.mcp_authorizations where id=p_id and status='pending' and expires_at>now()),'expired'))
$$;

create or replace function public.speakrecall_mcp_decide(p_id uuid,p_user uuid,p_approve boolean,p_code_hash text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare a public.mcp_authorizations;
begin
 select * into a from public.mcp_authorizations where id=p_id for update;
 if not found or a.status<>'pending' or a.expires_at<=now() then return jsonb_build_object('status','expired'); end if;
 if p_code_hash !~ '^[a-f0-9]{64}$' then raise exception 'invalid_hash'; end if;
 update public.mcp_authorizations set user_id=p_user,status=case when p_approve then 'approved' else 'denied' end,
 code_hash=case when p_approve then p_code_hash else null end,expires_at=now()+interval '90 seconds' where id=p_id;
 return jsonb_build_object('status',case when p_approve then 'approved' else 'denied' end,'state',a.state);
end $$;

create or replace function public.speakrecall_mcp_exchange(p_code_hash text,p_challenge text,p_resource text,p_token_hash text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare a public.mcp_authorizations;
begin
 select * into a from public.mcp_authorizations where code_hash=p_code_hash for update;
 if not found or a.status<>'approved' or a.expires_at<=now() or a.challenge<>p_challenge or a.resource<>p_resource
 then return jsonb_build_object('status','invalid_grant'); end if;
 -- A code can commit exactly one token, even across concurrent HTTP workers.
 update public.mcp_authorizations set status='exchanged',code_hash=null where id=a.id;
 insert into public.mcp_tokens(token_hash,user_id,resource) values(p_token_hash,a.user_id,a.resource);
 return jsonb_build_object('status','issued');
end $$;

create or replace function public.speakrecall_mcp_owner(p_token_hash text,p_resource text)
returns jsonb language sql security definer set search_path='' as $$
 select coalesce((select jsonb_build_object('user_id',user_id) from public.mcp_tokens
 where token_hash=p_token_hash and resource=p_resource and expires_at>now()),'{}'::jsonb)
$$;

create or replace function public.speakrecall_mcp_revoke(p_user uuid)
returns void language plpgsql security definer set search_path='' as $$
begin
 delete from public.mcp_tokens where user_id=p_user;
 update public.mcp_authorizations set status='denied',code_hash=null where user_id=p_user;
end $$;

create or replace function public.speakrecall_mcp_save(p_token_hash text,p_resource text,p_payload jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare t public.mcp_tokens; r public.mcp_receipts; c uuid; fp text; e text; j text;
begin
 -- Revocation and expiry are rechecked inside the saving transaction.
 select * into t from public.mcp_tokens where token_hash=p_token_hash and resource=p_resource and expires_at>now() for share;
 if not found then return jsonb_build_object('status','unauthorized'); end if;
 if p_payload is null or jsonb_typeof(p_payload)<>'object' then return jsonb_build_object('status','invalid_input'); end if;
 if not(p_payload ? 'english' and p_payload ? 'japanese')
 or exists(select 1 from jsonb_object_keys(p_payload) k where k not in ('english','japanese','context','target_expression','reason'))
 or exists(select 1 from jsonb_each(p_payload) v where jsonb_typeof(v.value)<>'string')
 then return jsonb_build_object('status','invalid_input'); end if;
 e=btrim(p_payload->>'english'); j=btrim(p_payload->>'japanese');
 if length(e) not between 1 and 2000 or length(j) not between 1 and 1000
 or length(coalesce(p_payload->>'context',''))>500 or length(coalesce(p_payload->>'target_expression',''))>200
 or length(coalesce(p_payload->>'reason',''))>200 then return jsonb_build_object('status','invalid_input'); end if;
 perform pg_advisory_xact_lock(hashtextextended(t.user_id::text,82));
 fp=encode(sha256(convert_to(jsonb_build_array(lower(regexp_replace(e,'\s+',' ','g')),regexp_replace(j,'\s+',' ','g'))::text,'UTF8')),'hex');
 select * into r from public.mcp_receipts where user_id=t.user_id and fingerprint=fp;
 if found then
  return jsonb_build_object('status',case when r.card_id is null then 'previously_deleted' else 'duplicate' end,'card_id',r.card_id);
 end if;
 if (select count(*) from public.mcp_receipts where user_id=t.user_id and created_at>now()-interval '1 day')>=100
 then return jsonb_build_object('status','daily_limit','message','今日の取り込み上限です。明日もう一度お試しください。'); end if;
 insert into public.cards(user_id,english,japanese,context,source,import_source,import_metadata)
 values(t.user_id,e,j,coalesce(p_payload->>'context',''),'manual','chatgpt',jsonb_build_object(
 'target_expression',coalesce(p_payload->>'target_expression',''),'reason',coalesce(p_payload->>'reason','')))
 returning id into c;
 insert into public.mcp_receipts(user_id,fingerprint,card_id) values(t.user_id,fp,c);
 return jsonb_build_object('status','saved','card_id',c,'message','SpeakRecallに保存しました。');
end $$;

revoke execute on function public.speakrecall_mcp_begin(uuid,text,text,text),public.speakrecall_mcp_details(uuid),
public.speakrecall_mcp_decide(uuid,uuid,boolean,text),public.speakrecall_mcp_exchange(text,text,text,text),
public.speakrecall_mcp_owner(text,text),public.speakrecall_mcp_revoke(uuid),public.speakrecall_mcp_save(text,text,jsonb)
from public,anon,authenticated;
grant execute on function public.speakrecall_mcp_begin(uuid,text,text,text),public.speakrecall_mcp_details(uuid),
public.speakrecall_mcp_decide(uuid,uuid,boolean,text),public.speakrecall_mcp_exchange(text,text,text,text),
public.speakrecall_mcp_owner(text,text),public.speakrecall_mcp_revoke(uuid),public.speakrecall_mcp_save(text,text,jsonb)
to service_role;
commit;
