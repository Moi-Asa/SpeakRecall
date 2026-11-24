-- Claude as a second save-only MCP client. Existing ChatGPT grants keep working.
-- Requires 20261114_asa82.sql, 20261114_conversation_capture.sql, 20261114_capture_preferences.sql
-- and 20261114_mcp_materials.sql. Repeatable. Apply before deploying the matching backend.
begin;
alter table public.mcp_authorizations add column if not exists client text not null default 'chatgpt' check(client in ('chatgpt','claude'));
alter table public.mcp_tokens add column if not exists client text not null default 'chatgpt' check(client in ('chatgpt','claude'));

create or replace function public.speakrecall_mcp_begin_client(p_id uuid,p_challenge text,p_state text,p_resource text,p_client text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare result jsonb;
begin
 if p_client is null or p_client not in ('chatgpt','claude') then raise exception 'invalid_client'; end if;
 result=public.speakrecall_mcp_begin(p_id,p_challenge,p_state,p_resource);
 if result->>'status'='pending' then update public.mcp_authorizations set client=p_client where id=p_id; end if;
 return result;
end $$;

create or replace function public.speakrecall_mcp_details(p_id uuid)
returns jsonb language sql security definer set search_path='' as $$
 select coalesce((select jsonb_build_object('status','pending','client',client) from public.mcp_authorizations where id=p_id and status='pending' and expires_at>now()),
 jsonb_build_object('status','expired'))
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
 return jsonb_build_object('status',case when p_approve then 'approved' else 'denied' end,'state',a.state,'client',a.client);
end $$;

-- A code belongs to the client that started the request. Another client cannot redeem it.
create or replace function public.speakrecall_mcp_exchange_client(p_code_hash text,p_challenge text,p_resource text,p_token_hash text,p_client text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare a public.mcp_authorizations;
begin
 select * into a from public.mcp_authorizations where code_hash=p_code_hash for update;
 if not found or a.status<>'approved' or a.expires_at<=now() or a.challenge<>p_challenge or a.resource<>p_resource
 or a.client is distinct from p_client
 then return jsonb_build_object('status','invalid_grant'); end if;
 -- A code can commit exactly one token, even across concurrent HTTP workers.
 update public.mcp_authorizations set status='exchanged',code_hash=null where id=a.id;
 insert into public.mcp_tokens(token_hash,user_id,resource,client) values(p_token_hash,a.user_id,a.resource,a.client);
 return jsonb_build_object('status','issued');
end $$;

create or replace function public.speakrecall_mcp_exchange(p_code_hash text,p_challenge text,p_resource text,p_token_hash text)
returns jsonb language sql security definer set search_path='' as $$
 select public.speakrecall_mcp_exchange_client(p_code_hash,p_challenge,p_resource,p_token_hash,'chatgpt')
$$;

-- Same body as 20261114_mcp_materials.sql; only the accepted import sources change.
create or replace function public.speakrecall_mcp_queue_material(p_card uuid,p_user uuid)
returns text language plpgsql security definer set search_path='' as $$
declare c public.cards; lim integer; used integer; generation uuid=gen_random_uuid(); m date=public.speakrecall_month();
begin
 -- Same monthly generation allowance as normal AI card registration.
 select case when plan='pro' then 300 else 30 end into lim from public.profiles where user_id=p_user for update;
 if not found then return 'unavailable'; end if;
 select * into c from public.cards where id=p_card and user_id=p_user and import_source in ('chatgpt','claude') for update;
 if not found then return 'unavailable'; end if;
 if c.materials is not null then return 'ready'; end if;
 if exists(select 1 from public.material_jobs where card_id=c.id and revision=c.material_revision) then return c.material_status; end if;
 insert into public.ai_usage(user_id,month) values(p_user,m) on conflict do nothing;
 select cards_used into used from public.ai_usage where user_id=p_user and month=m for update;
 if used>=lim then return 'monthly_quota'; end if;
 insert into public.ai_jobs(id,user_id,month,card_charged) values(generation,p_user,m,true);
 insert into public.material_jobs(card_id,user_id,generation_id,revision,payload)
 values(c.id,p_user,generation,c.material_revision,jsonb_build_object('japanese',c.japanese,'english',c.english,'context',c.context));
 update public.ai_usage set cards_used=cards_used+1 where user_id=p_user and month=m;
 update public.cards set source='ai',material_status='pending' where id=c.id;
 return 'pending';
end $$;

-- Same body as 20261114_mcp_materials.sql; the import source is the token's client.
create or replace function public.speakrecall_mcp_save(p_token_hash text,p_resource text,p_payload jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare t public.mcp_tokens; r public.mcp_receipts; c uuid; fp text; e text; j text; generation_state text;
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
 values(t.user_id,e,j,coalesce(p_payload->>'context',''),'manual',t.client,jsonb_build_object(
 'target_expression',coalesce(p_payload->>'target_expression',''),'reason',coalesce(p_payload->>'reason','')))
 returning id into c;
 insert into public.mcp_receipts(user_id,fingerprint,card_id) values(t.user_id,fp,c);
 -- A generation queue failure must not discard the selected phrase.
 begin
  generation_state=public.speakrecall_mcp_queue_material(c,t.user_id);
 exception when others then generation_state='unavailable';
 end;
 update public.cards set import_metadata=coalesce(import_metadata,'{}'::jsonb)||jsonb_build_object('initial_generation_status',generation_state) where id=c;
 return jsonb_build_object('status','saved','card_id',c,'generation_status',generation_state,
  'message',case when generation_state='pending' then 'フレーズを保存し、教材をバックグラウンド生成します。' else 'フレーズは保存しました。教材生成は開始できませんでした。利用枠と接続をご確認ください。' end);
end $$;

revoke execute on function public.speakrecall_mcp_begin_client(uuid,text,text,text,text),
public.speakrecall_mcp_exchange_client(text,text,text,text,text) from public,anon,authenticated;
grant execute on function public.speakrecall_mcp_begin_client(uuid,text,text,text,text),
public.speakrecall_mcp_exchange_client(text,text,text,text,text) to service_role;
commit;
