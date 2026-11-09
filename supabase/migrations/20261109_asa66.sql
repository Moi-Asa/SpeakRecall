begin;
alter table public.ai_jobs add column if not exists card_charged boolean not null default true;
alter table public.cards add column if not exists material_revision integer not null default 1;
alter table public.cards add column if not exists material_status text not null default 'ready' check(material_status in ('pending','processing','ready','failed'));
create table if not exists public.material_jobs (
 id uuid primary key default gen_random_uuid(),
 card_id uuid not null references public.cards(id) on delete cascade,
 user_id uuid not null references auth.users(id) on delete cascade,
 generation_id uuid not null references public.ai_jobs(id),
 revision integer not null, payload jsonb not null,
 state text not null default 'pending' check(state in ('pending','processing','ready','failed')),
 attempts integer not null default 0, max_attempts integer not null default 3,
 available_at timestamptz not null default now(),lease_until timestamptz, lease_token uuid,
 error_code text,model text,prompt_version text,
 created_at timestamptz not null default now(),updated_at timestamptz not null default now(),finished_at timestamptz,
 unique(card_id,revision)
);
create index if not exists material_jobs_pending on public.material_jobs(state,available_at);
alter table public.material_jobs enable row level security;
drop policy if exists own_material_jobs on public.material_jobs;
create policy own_material_jobs on public.material_jobs for select to authenticated using(user_id=(select auth.uid()));
revoke all on public.material_jobs from public,anon,authenticated;
grant select on public.material_jobs to authenticated;
grant all on public.material_jobs to service_role;

-- Existing jobs stay charged. New suggestions are metered API requests, not saved cards.
create or replace function public.speakrecall_begin_draft(p_user uuid,p_job uuid,p_request uuid,p_hash text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare j public.ai_jobs; cached jsonb; m date=public.speakrecall_month();
begin
 perform 1 from public.profiles where user_id=p_user for update;
 if not found then raise exception 'unknown_user'; end if;
 if (select count(*) from public.ai_requests where user_id=p_user and created_at>now()-interval '1 minute')>=6 then raise exception 'request_rate_limit'; end if;
 insert into public.ai_usage(user_id,month) values(p_user,m) on conflict do nothing;
 insert into public.ai_jobs(id,user_id,month,card_charged) values(p_job,p_user,m,false) on conflict do nothing;
 select * into j from public.ai_jobs where id=p_job for update;
 if j.user_id<>p_user then raise exception 'job_not_owned'; end if;
 if j.month<>m then raise exception 'job_expired'; end if;
 select result into cached from public.ai_requests where job_id=p_job and stage='suggest' and input_hash=p_hash and status='completed' order by created_at desc limit 1;
 if cached is not null then return jsonb_build_object('cached',true,'result',cached); end if;
 if j.lease_until>now() then raise exception 'generation_busy'; end if;
 if j.suggestion_count>=2 then raise exception 'regeneration_limit'; end if;
 update public.ai_jobs set suggestion_count=suggestion_count+1,request_count=request_count+1,lease_until=now()+interval '90 seconds' where id=p_job;
 insert into public.ai_requests(id,job_id,user_id,month,stage,input_hash) values(p_request,p_job,p_user,m,'suggest',p_hash);
 return jsonb_build_object('cached',false,'request_id',p_request);
end $$;

-- Card + quota + durable job commit in one transaction. Idempotency key is the card UUID.
create or replace function public.speakrecall_save_ai(p_card uuid,p_generation uuid,p_payload jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare c public.cards; j public.ai_jobs; used integer; lim integer; m date=public.speakrecall_month();
begin
 if auth.uid() is null then raise exception 'not_authenticated'; end if;
 if not public.speakrecall_alpha_allowed() then raise exception 'alpha_access_denied'; end if;
 select case when plan='pro' then 300 else 30 end into lim from public.profiles where user_id=auth.uid() for update;
 select * into c from public.cards where id=p_card;
 if found then
  if c.user_id<>auth.uid() then raise exception 'card_not_found'; end if;
  if not exists(select 1 from public.material_jobs where card_id=c.id and generation_id=p_generation and payload=p_payload) then raise exception 'event_conflict'; end if;
  return to_jsonb(c);
 end if;
 if length(trim(coalesce(p_payload->>'japanese',''))) not between 1 and 1000 or length(trim(coalesce(p_payload->>'english',''))) not between 1 and 2000 or length(coalesce(p_payload->>'context',''))>2000 then raise exception 'invalid_request'; end if;
 insert into public.ai_usage(user_id,month) values(auth.uid(),m) on conflict do nothing;
 select cards_used into used from public.ai_usage where user_id=auth.uid() and month=m for update;
 select * into j from public.ai_jobs where id=p_generation for update;
 if found then
  if j.user_id<>auth.uid() then raise exception 'job_not_owned'; end if;
  if j.month<>m then raise exception 'job_expired'; end if;
  if exists(select 1 from public.material_jobs where generation_id=p_generation) then raise exception 'event_conflict'; end if;
 end if;
 if j.id is null or not j.card_charged then
  if used>=lim then raise exception 'monthly_quota'; end if;
  update public.ai_usage set cards_used=cards_used+1 where user_id=auth.uid() and month=m;
 end if;
 insert into public.ai_jobs(id,user_id,month,card_charged) values(p_generation,auth.uid(),m,true) on conflict(id) do update set card_charged=true;
 insert into public.cards(id,user_id,japanese,english,context,source,material_status) values(p_card,auth.uid(),p_payload->>'japanese',p_payload->>'english',coalesce(p_payload->>'context',''),'ai','pending') returning * into c;
 insert into public.material_jobs(card_id,user_id,generation_id,revision,payload) values(c.id,auth.uid(),p_generation,c.material_revision,p_payload);
 return to_jsonb(c);
end $$;

-- Invalidate the previous revision even if the worker is currently calling the provider.
create or replace function public.speakrecall_material_revision() returns trigger language plpgsql set search_path='' as $$
begin
 if (new.english,new.japanese,new.context) is distinct from (old.english,old.japanese,old.context) or (new.source='manual' and old.source='ai') then
  new.material_revision=old.material_revision+1;
  new.materials=null;new.practice_type=null;new.target_expression=null;
  new.material_status=case when new.source='manual' then 'ready' else 'failed' end;
 end if;
 return new;
end $$;
drop trigger if exists speakrecall_material_revision on public.cards;
create trigger speakrecall_material_revision before update on public.cards for each row execute function public.speakrecall_material_revision();

create or replace function public.speakrecall_retry_materials(p_card uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare c public.cards; j public.material_jobs; prior public.material_jobs;
begin
 if auth.uid() is null or not public.speakrecall_alpha_allowed() then raise exception 'not_authenticated'; end if;
 select * into c from public.cards where id=p_card and user_id=auth.uid() for update;
 if not found then raise exception 'card_not_found'; end if;
 select * into j from public.material_jobs where card_id=p_card and revision=c.material_revision for update;
 if c.materials is not null or c.source<>'ai' or c.material_status in ('pending','processing','ready') then return to_jsonb(c); end if;
 -- Three attempts across revisions of this saved card, not three on each button press.
 if (select coalesce(sum(attempts),0) from public.material_jobs where card_id=p_card)>=3 then raise exception 'regeneration_limit'; end if;
 if j.id is null then
  select * into prior from public.material_jobs where card_id=p_card order by revision desc limit 1;
  if not found then raise exception 'invalid_request'; end if;
  insert into public.material_jobs(card_id,user_id,generation_id,revision,payload)
   values(c.id,c.user_id,prior.generation_id,c.material_revision,jsonb_build_object('japanese',c.japanese,'english',c.english,'context',c.context)) returning * into j;
 end if;
 update public.material_jobs set state='pending',available_at=greatest(available_at,now()),error_code=null,updated_at=now() where id=j.id and state='failed';
 update public.cards set material_status='pending' where id=p_card returning * into c;
 return to_jsonb(c);
end $$;

-- Only the worker's service role can lease work. SKIP LOCKED supports multiple workers safely.
create or replace function public.speakrecall_claim_material(p_model text,p_prompt text) returns jsonb language plpgsql security definer set search_path='' as $$
declare j public.material_jobs; expired uuid;
begin
 for expired in select c.id from public.cards c where exists(select 1 from public.material_jobs q where q.card_id=c.id and q.revision=c.material_revision and q.state='processing' and q.lease_until<now() and (select coalesce(sum(attempts),0) from public.material_jobs where card_id=c.id)>=3) for update skip locked loop
  update public.material_jobs set state='failed',error_code='worker_lease_expired',updated_at=now(),finished_at=now() where card_id=expired and state='processing' and lease_until<now();
  update public.cards set material_status='failed' where id=expired;
 end loop;
 -- Lock card before job, matching retry/finish and avoiding opposite lock ordering.
 select q.* into j from public.material_jobs q
 where q.card_id=(select c.id from public.cards c where c.source='ai' and c.materials is null
  and (select coalesce(sum(attempts),0) from public.material_jobs where card_id=c.id)<3
  and exists(select 1 from public.material_jobs k where k.card_id=c.id and k.revision=c.material_revision and ((k.state='pending' and k.available_at<=now()) or (k.state='processing' and k.lease_until<now())))
  order by c.created_at for update skip locked limit 1)
 and q.revision=(select material_revision from public.cards where id=q.card_id)
 for update;
 if not found then return null; end if;
 update public.material_jobs set state='processing',attempts=attempts+1,lease_token=gen_random_uuid(),lease_until=now()+interval '120 seconds',model=p_model,prompt_version=p_prompt,updated_at=now() where id=j.id returning * into j;
 insert into public.ai_requests(id,job_id,user_id,month,stage,input_hash,result)
  select j.lease_token,j.generation_id,j.user_id,a.month,'materials',j.id::text,
   jsonb_build_object('job_id',j.id,'model',p_model,'prompt_version',p_prompt,'usage_known',false)
  from public.ai_jobs a where a.id=j.generation_id;
 update public.cards set material_status='processing' where id=j.card_id and material_revision=j.revision;
 return to_jsonb(j);
end $$;

-- Fenced completion: a reclaimed lease or obsolete/deleted card can never be overwritten.
create or replace function public.speakrecall_finish_material(p_job uuid,p_token uuid,p_result jsonb,p_error text,p_retry boolean,p_metrics jsonb)
returns void language plpgsql security definer set search_path='' as $$
declare j public.material_jobs; c public.cards; next_state text; rid uuid; accounted public.ai_requests;
begin
 -- Account the claimed call even when the user deleted the card during generation.
 update public.ai_requests set status=case when p_error is null then 'completed' else 'failed' end,
  result=jsonb_build_object('job_id',p_job,'error_code',p_error,'metrics',p_metrics),api_calls=coalesce((p_metrics->>'calls')::integer,0),input_tokens=coalesce((p_metrics->>'input')::bigint,0),output_tokens=coalesce((p_metrics->>'output')::bigint,0)
  where id=p_token and result->>'job_id'=p_job::text and status='pending' returning * into accounted;
 if found then
  update public.ai_usage set api_calls=api_calls+accounted.api_calls,input_tokens=input_tokens+accounted.input_tokens,output_tokens=output_tokens+accounted.output_tokens where user_id=accounted.user_id and month=accounted.month;
 end if;
 select card_id into rid from public.material_jobs where id=p_job;
 select * into c from public.cards where id=rid for update;
 select * into j from public.material_jobs where id=p_job for update;
 if not found then return; end if;
 if j.lease_token is distinct from p_token or j.state<>'processing' then return; end if;
 if c.id is null or c.material_revision<>j.revision or c.source<>'ai' then
  update public.material_jobs set state='failed',error_code='obsolete_revision',finished_at=now(),updated_at=now() where id=j.id;return;
 end if;
 if p_error is null then
  if p_result->>'english' is distinct from c.english or jsonb_array_length(p_result->'variations') is distinct from 5 or jsonb_array_length(p_result->'conversations') is distinct from 2 then raise exception 'invalid_materials'; end if;
  update public.cards set materials=p_result,practice_type=p_result->>'practiceType',target_expression=p_result->>'targetExpression',material_status='ready' where id=c.id;
  next_state='ready';
 else
  next_state=case when p_retry and (select coalesce(sum(attempts),0) from public.material_jobs where card_id=c.id)<3 then 'pending' else 'failed' end;
  update public.cards set material_status=next_state where id=c.id;
 end if;
 update public.material_jobs set state=next_state,error_code=p_error,available_at=now()+make_interval(secs=>30*power(2,j.attempts-1)::integer),lease_until=null,updated_at=now(),finished_at=case when next_state in ('ready','failed') then now() else null end where id=j.id;
end $$;

revoke all on function public.speakrecall_material_revision() from public,anon,authenticated;
revoke all on function public.speakrecall_save_ai(uuid,uuid,jsonb),public.speakrecall_retry_materials(uuid) from public,anon,service_role;
grant execute on function public.speakrecall_save_ai(uuid,uuid,jsonb),public.speakrecall_retry_materials(uuid) to authenticated;
revoke all on function public.speakrecall_begin_draft(uuid,uuid,uuid,text),public.speakrecall_claim_material(text,text),public.speakrecall_finish_material(uuid,uuid,jsonb,text,boolean,jsonb) from public,anon,authenticated;
grant execute on function public.speakrecall_begin_draft(uuid,uuid,uuid,text),public.speakrecall_claim_material(text,text),public.speakrecall_finish_material(uuid,uuid,jsonb,text,boolean,jsonb) to service_role;
commit;
