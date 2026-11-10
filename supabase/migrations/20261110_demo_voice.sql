begin;
create table if not exists public.voice_demo_requests (
 id uuid primary key, actor text not null, operation text not null check(operation in ('transcribe','evaluate')),
 payload_hash text not null, created_at timestamptz not null default now(),
 status text not null default 'pending' check(status in ('pending','succeeded','failed')),
 duration_ms integer, audio_seconds numeric, input_tokens integer, output_tokens integer, model text, error_code text
);
create index if not exists voice_demo_actor_created on public.voice_demo_requests(actor,created_at);
alter table public.voice_demo_requests enable row level security;
revoke all on public.voice_demo_requests from public,anon,authenticated;
grant all on public.voice_demo_requests to service_role;
create or replace function public.speakrecall_begin_demo_voice(p_actor text,p_id uuid,p_operation text,p_hash text,p_reserve integer,p_budget bigint)
returns jsonb language plpgsql security definer set search_path='' as $$
declare m date:=(date_trunc('month',now() at time zone 'UTC'))::date; amount bigint;
begin
 if length(p_actor)<>64 or p_operation not in ('transcribe','evaluate') or p_reserve<>10000 or p_budget<=0 then return jsonb_build_object('error','voice_budget'); end if;
 -- Shared budget row serializes all anonymous reservations across workers/instances.
 insert into public.voice_budget(month) values(m) on conflict do nothing;
 select reserved_microusd into amount from public.voice_budget where month=m for update;
 if exists(select 1 from public.voice_demo_requests where id=p_id) then return jsonb_build_object('error','voice_request_used'); end if;
 if (select count(*) from public.voice_demo_requests where actor=p_actor and created_at>=(date_trunc('day',now() at time zone 'UTC') at time zone 'UTC'))>=6 then return jsonb_build_object('error','voice_quota'); end if;
 if (select count(*) from public.voice_demo_requests where actor=p_actor and created_at>now()-interval '1 minute')>=4 then return jsonb_build_object('error','voice_rate_limit'); end if;
 if amount+p_reserve>p_budget then return jsonb_build_object('error','voice_budget'); end if;
 insert into public.voice_demo_requests(id,actor,operation,payload_hash) values(p_id,p_actor,p_operation,p_hash);
 update public.voice_budget set reserved_microusd=reserved_microusd+p_reserve where month=m;
 return jsonb_build_object('allowed',true);
end;
$$;
revoke all on function public.speakrecall_begin_demo_voice(text,uuid,text,text,integer,bigint) from public,anon,authenticated;
grant execute on function public.speakrecall_begin_demo_voice(text,uuid,text,text,integer,bigint) to service_role;
commit;
