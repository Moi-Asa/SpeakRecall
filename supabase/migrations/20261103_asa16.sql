begin;
alter table public.profiles add column alpha_access boolean not null default false;
create table public.alpha_config(id boolean primary key default true check(id),private_enabled boolean not null default false);
insert into public.alpha_config values(true,false);
alter table public.alpha_config enable row level security;
revoke all on public.alpha_config from public,anon,authenticated;
grant all on public.alpha_config to service_role;

create function public.speakrecall_alpha_allowed() returns boolean language sql stable security definer set search_path='' as $$
 select not (select private_enabled from public.alpha_config where id) or exists(select 1 from public.profiles where user_id=auth.uid() and alpha_access)
$$;
revoke execute on function public.speakrecall_alpha_allowed() from public,anon;
grant execute on function public.speakrecall_alpha_allowed() to authenticated;
create function public.speakrecall_alpha_status(p_user uuid) returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('private_enabled',(select private_enabled from public.alpha_config where id),'member',exists(select 1 from public.profiles where user_id=p_user and alpha_access))
$$;
revoke execute on function public.speakrecall_alpha_status(uuid) from public,anon,authenticated;
grant execute on function public.speakrecall_alpha_status(uuid) to service_role;

create function public.speakrecall_alpha_capacity() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.alpha_access and (tg_op='INSERT' or not old.alpha_access) then
  perform pg_advisory_xact_lock(161603);
  if (select count(*) from public.profiles where alpha_access)>=6 then raise exception 'alpha_capacity'; end if;
 end if;
 return new;
end $$;
create trigger alpha_capacity before insert or update on public.profiles for each row execute function public.speakrecall_alpha_capacity();
revoke execute on function public.speakrecall_alpha_capacity() from public,anon,authenticated;
do $$declare t text;begin
 foreach t in array array['profiles','cards','review_history','ai_usage','practice_attempts'] loop
  execute format('create policy alpha_gate on public.%I as restrictive for all to authenticated using(public.speakrecall_alpha_allowed()) with check(public.speakrecall_alpha_allowed())',t);
 end loop;
end $$;

alter function public.speakrecall_review(uuid,uuid,text,text) rename to speakrecall_review_internal;
revoke execute on function public.speakrecall_review_internal(uuid,uuid,text,text) from public,anon,authenticated,service_role;
create function public.speakrecall_review(p_card uuid,p_event uuid,p_rating text,p_exercise text) returns jsonb language plpgsql security definer set search_path='' as $$
begin
 if not public.speakrecall_alpha_allowed() then raise exception 'alpha_access_denied'; end if;
 return public.speakrecall_review_internal(p_card,p_event,p_rating,p_exercise);
end $$;
revoke execute on function public.speakrecall_review(uuid,uuid,text,text) from public,anon;
grant execute on function public.speakrecall_review(uuid,uuid,text,text) to authenticated;
alter function public.speakrecall_attempts(uuid,jsonb,boolean,boolean) rename to speakrecall_attempts_internal;
revoke execute on function public.speakrecall_attempts_internal(uuid,jsonb,boolean,boolean) from public,anon,authenticated,service_role;
create function public.speakrecall_attempts(p_card uuid,p_attempts jsonb,p_complete boolean,p_schedule boolean) returns void language plpgsql security definer set search_path='' as $$
begin
 if not public.speakrecall_alpha_allowed() then raise exception 'alpha_access_denied'; end if;
 perform public.speakrecall_attempts_internal(p_card,p_attempts,p_complete,p_schedule);
end $$;
revoke execute on function public.speakrecall_attempts(uuid,jsonb,boolean,boolean) from public,anon;
grant execute on function public.speakrecall_attempts(uuid,jsonb,boolean,boolean) to authenticated;

create table public.deletion_requests(user_id uuid primary key references auth.users(id) on delete cascade,requested_at timestamptz not null default now());
alter table public.deletion_requests enable row level security;
revoke all on public.deletion_requests from public,anon,authenticated;
grant select on public.deletion_requests to authenticated;
grant all on public.deletion_requests to service_role;
create policy own_deletion_request on public.deletion_requests for select to authenticated using(user_id=auth.uid());
alter function public.speakrecall_begin_ai(uuid,uuid,uuid,text,text) rename to speakrecall_begin_ai_internal;
revoke execute on function public.speakrecall_begin_ai_internal(uuid,uuid,uuid,text,text) from public,anon,authenticated,service_role;
create function public.speakrecall_begin_ai(p_user uuid,p_job uuid,p_request uuid,p_stage text,p_hash text) returns jsonb language plpgsql security definer set search_path='' as $$
begin
 if (select private_enabled from public.alpha_config where id) then
  if not exists(select 1 from public.profiles where user_id=p_user and alpha_access) then raise exception 'alpha_access_denied'; end if;
  perform pg_advisory_xact_lock(161604);
  if not exists(select 1 from public.ai_jobs where id=p_job) and (select coalesce(sum(cards_used),0) from public.ai_usage where month=public.speakrecall_month())>=150 then raise exception 'monthly_quota'; end if;
 end if;
 return public.speakrecall_begin_ai_internal(p_user,p_job,p_request,p_stage,p_hash);
end $$;
revoke execute on function public.speakrecall_begin_ai(uuid,uuid,uuid,text,text) from public,anon,authenticated;
grant execute on function public.speakrecall_begin_ai(uuid,uuid,uuid,text,text) to service_role;
create function public.speakrecall_request_deletion() returns void language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null then raise exception 'not_authenticated'; end if;
 insert into public.deletion_requests(user_id) values(auth.uid()) on conflict(user_id) do nothing;
end $$;
revoke execute on function public.speakrecall_request_deletion() from public,anon;
grant execute on function public.speakrecall_request_deletion() to authenticated;
commit;
