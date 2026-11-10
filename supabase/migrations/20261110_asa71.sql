begin;
-- Service-role only. A future billing webhook can grant these entitlements.
create table if not exists public.voice_entitlements (
 user_id uuid primary key references auth.users(id) on delete cascade,
 enabled boolean not null default false,
 monthly_requests integer not null default 0 check(monthly_requests between 0 and 100000)
);
create table if not exists public.voice_budget (
 month date primary key, reserved_microusd bigint not null default 0 check(reserved_microusd>=0)
);
create table if not exists public.voice_requests (
 id uuid primary key, user_id uuid not null references auth.users(id) on delete cascade,
 operation text not null check(operation in ('transcribe','evaluate')),
 payload_hash text not null, reserved_microusd integer not null check(reserved_microusd>0),
 created_at timestamptz not null default now(),
 status text not null default 'pending' check(status in ('pending','succeeded','failed')),
 duration_ms integer, audio_seconds numeric, input_tokens integer, output_tokens integer,
 model text, error_code text
);
create index if not exists voice_requests_user_created on public.voice_requests(user_id,created_at);
alter table public.voice_entitlements enable row level security;
alter table public.voice_budget enable row level security;
alter table public.voice_requests enable row level security;
revoke all on public.voice_entitlements,public.voice_budget,public.voice_requests from public,anon,authenticated;
grant all on public.voice_entitlements,public.voice_budget,public.voice_requests to service_role;

create or replace function public.speakrecall_voice_access(p_user uuid)
returns jsonb language sql security definer set search_path='' as $$
 select jsonb_build_object('enabled',coalesce((select enabled and monthly_requests>0 from public.voice_entitlements where user_id=p_user),false));
$$;
create or replace function public.speakrecall_begin_voice(p_user uuid,p_id uuid,p_operation text,p_hash text,p_reserve integer,p_budget bigint)
returns jsonb language plpgsql security definer set search_path='' as $$
declare entitlement public.voice_entitlements; m date:=(date_trunc('month',now() at time zone 'UTC'))::date; used bigint; amount bigint;
begin
 if p_reserve<=0 or p_reserve>10000 or p_budget<=0 or p_operation not in ('transcribe','evaluate') then return jsonb_build_object('error','voice_budget'); end if;
 select * into entitlement from public.voice_entitlements where user_id=p_user for update;
 if not found or not entitlement.enabled or entitlement.monthly_requests<=0 then return jsonb_build_object('error','voice_pro_required'); end if;
 if exists(select 1 from public.voice_requests where id=p_id) then return jsonb_build_object('error','voice_request_used'); end if;
 select count(*) into used from public.voice_requests where user_id=p_user and created_at>=(m::timestamp at time zone 'UTC');
 if used>=entitlement.monthly_requests then return jsonb_build_object('error','voice_quota'); end if;
 -- Also bound bursts independently of the commercial monthly allowance.
 if (select count(*) from public.voice_requests where user_id=p_user and created_at>now()-interval '1 minute')>=10 then return jsonb_build_object('error','voice_rate_limit'); end if;
 insert into public.voice_budget(month) values(m) on conflict do nothing;
 select reserved_microusd into amount from public.voice_budget where month=m for update;
 if amount+p_reserve>p_budget then return jsonb_build_object('error','voice_budget'); end if;
 insert into public.voice_requests(id,user_id,operation,payload_hash,reserved_microusd) values(p_id,p_user,p_operation,p_hash,p_reserve);
 update public.voice_budget set reserved_microusd=reserved_microusd+p_reserve where month=m;
 return jsonb_build_object('allowed',true);
end;
$$;
revoke all on function public.speakrecall_voice_access(uuid) from public,anon,authenticated;
revoke all on function public.speakrecall_begin_voice(uuid,uuid,text,text,integer,bigint) from public,anon,authenticated;
grant execute on function public.speakrecall_voice_access(uuid) to service_role;
grant execute on function public.speakrecall_begin_voice(uuid,uuid,text,text,integer,bigint) to service_role;
commit;
