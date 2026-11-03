-- SpeakRecall ASA-26. Run once in the Supabase SQL Editor.
begin;
create table public.profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  plan text not null default 'free' check (plan in ('free','pro'))
);
create table public.ai_usage (
  user_id uuid not null references auth.users(id) on delete cascade,
  month date not null,
  cards_used integer not null default 0 check(cards_used >= 0),
  api_calls integer not null default 0,
  input_tokens bigint not null default 0,
  output_tokens bigint not null default 0,
  primary key(user_id,month)
);
create table public.ai_jobs (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  month date not null,
  created_at timestamptz not null default now(),
  lease_until timestamptz,
  request_count integer not null default 0,
  suggestion_count integer not null default 0,
  material_count integer not null default 0
);
create table public.ai_requests (
  id uuid primary key,
  job_id uuid not null references public.ai_jobs(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  month date not null,
  stage text not null check(stage in ('suggest','materials')),
  input_hash text not null,
  status text not null default 'pending' check(status in ('pending','completed','failed')),
  result jsonb,
  api_calls integer not null default 0,
  input_tokens bigint not null default 0,
  output_tokens bigint not null default 0,
  created_at timestamptz not null default now()
);
create index ai_requests_user_time on public.ai_requests(user_id,created_at);
create table public.cards (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  japanese text not null check(length(trim(japanese)) between 1 and 1000),
  english text not null check(length(trim(english)) between 1 and 2000),
  context text not null default '' check(length(context)<=2000),
  source text not null default 'manual' check(source in ('manual','ai')),
  materials jsonb,
  practice_type text check(practice_type in ('reaction','pattern','vocabulary')),
  target_expression text,
  legacy_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  next_review_at timestamptz not null default now(),
  review_step integer not null default 0 check(review_step between 0 and 2),
  unique(user_id,legacy_id)
);
create index cards_owner_due on public.cards(user_id,next_review_at);
create table public.review_history (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  card_id uuid not null references public.cards(id) on delete cascade,
  event_id uuid not null,
  exercise_id text not null,
  rating text not null check(rating in ('again','hard','good')),
  input_mode text not null default 'flashcard',
  practiced_at timestamptz not null default now(),
  next_review_at timestamptz not null,
  unique(user_id,event_id)
);
create function public.speakrecall_profile() returns trigger language plpgsql security definer set search_path='' as $$
begin insert into public.profiles(user_id) values(new.id) on conflict do nothing; return new; end $$;
create trigger speakrecall_new_user after insert on auth.users for each row execute function public.speakrecall_profile();
insert into public.profiles(user_id) select id from auth.users on conflict do nothing;
create function public.speakrecall_card_stamp() returns trigger language plpgsql set search_path='' as $$
begin new.updated_at=now(); return new; end $$;
create trigger speakrecall_update_card before update on public.cards for each row execute function public.speakrecall_card_stamp();

alter table public.profiles enable row level security;
alter table public.cards enable row level security;
alter table public.review_history enable row level security;
alter table public.ai_usage enable row level security;
alter table public.ai_jobs enable row level security;
alter table public.ai_requests enable row level security;
create policy own_profile on public.profiles for select to authenticated using(user_id=(select auth.uid()));
create policy own_cards on public.cards for all to authenticated using(user_id=(select auth.uid())) with check(user_id=(select auth.uid()));
create policy own_reviews on public.review_history for select to authenticated using(user_id=(select auth.uid()));
create policy own_usage on public.ai_usage for select to authenticated using(user_id=(select auth.uid()));
-- No client policy grants writes to plans, quotas, jobs or API records.
revoke all on public.profiles,public.cards,public.review_history,public.ai_usage,public.ai_jobs,public.ai_requests from anon,authenticated;
grant select on public.profiles,public.review_history,public.ai_usage to authenticated;
grant select,insert,update,delete on public.cards to authenticated;
grant all on public.profiles,public.cards,public.review_history,public.ai_usage,public.ai_jobs,public.ai_requests to service_role;

create function public.speakrecall_month(at_time timestamptz default now()) returns date language sql stable set search_path='' as $$
  select date_trunc('month',at_time at time zone 'Asia/Tokyo')::date
$$;
create function public.speakrecall_usage(p_user uuid) returns jsonb language sql security definer set search_path='' as $$
  select jsonb_build_object('month',public.speakrecall_month(),'limit',case when p.plan='pro' then 300 else 30 end,'used',coalesce(u.cards_used,0),'api_calls',coalesce(u.api_calls,0),'input_tokens',coalesce(u.input_tokens,0),'output_tokens',coalesce(u.output_tokens,0))
  from public.profiles p left join public.ai_usage u on u.user_id=p.user_id and u.month=public.speakrecall_month() where p.user_id=p_user
$$;

-- Server-only reservation: row locks serialize monthly quota and concurrent generation.
-- A slot is charged on the first attempted API call of a job, including cancellation/errors.
create function public.speakrecall_begin_ai(p_user uuid,p_job uuid,p_request uuid,p_stage text,p_hash text) returns jsonb language plpgsql security definer set search_path='' as $$
declare m date:=public.speakrecall_month(); lim integer; used integer; j public.ai_jobs; cached jsonb;
begin
  if p_stage not in ('suggest','materials') or length(p_hash)<>64 then raise exception 'invalid_request'; end if;
  select case when plan='pro' then 300 else 30 end into lim from public.profiles where user_id=p_user;
  if lim is null then raise exception 'unknown_user'; end if;
  insert into public.ai_usage(user_id,month) values(p_user,m) on conflict do nothing;
  select cards_used into used from public.ai_usage where user_id=p_user and month=m for update;
  select * into j from public.ai_jobs where id=p_job for update;
  if found then
    if j.user_id<>p_user then raise exception 'job_not_owned'; end if;
    if j.month<>m then raise exception 'job_expired'; end if;
    select result into cached from public.ai_requests where job_id=p_job and stage=p_stage and input_hash=p_hash and status='completed' order by created_at desc limit 1;
    if cached is not null then return jsonb_build_object('cached',true,'result',cached); end if;
    if j.lease_until>now() then raise exception 'generation_busy'; end if;
  else
    if used>=lim then raise exception 'monthly_quota'; end if;
    insert into public.ai_jobs(id,user_id,month) values(p_job,p_user,m) returning * into j;
    update public.ai_usage set cards_used=cards_used+1 where user_id=p_user and month=m;
  end if;
  if (select count(*) from public.ai_requests where user_id=p_user and created_at>now()-interval '1 minute')>=6 then raise exception 'request_rate_limit'; end if;
  if j.request_count>=4 or (p_stage='suggest' and j.suggestion_count>=2) or (p_stage='materials' and j.material_count>=3) then raise exception 'regeneration_limit'; end if;
  update public.ai_jobs set lease_until=now()+interval '90 seconds',request_count=request_count+1,suggestion_count=suggestion_count+case when p_stage='suggest' then 1 else 0 end,material_count=material_count+case when p_stage='materials' then 1 else 0 end where id=p_job;
  insert into public.ai_requests(id,job_id,user_id,month,stage,input_hash) values(p_request,p_job,p_user,m,p_stage,p_hash);
  return jsonb_build_object('cached',false,'request_id',p_request);
end $$;

create function public.speakrecall_finish_ai(p_request uuid,p_success boolean,p_result jsonb,p_calls integer,p_input bigint,p_output bigint) returns void language plpgsql security definer set search_path='' as $$
declare r public.ai_requests;
begin
  select * into r from public.ai_requests where id=p_request for update;
  if not found or r.status<>'pending' then return; end if;
  update public.ai_requests set status=case when p_success then 'completed' else 'failed' end,result=case when p_success then p_result else null end,api_calls=greatest(p_calls,0),input_tokens=greatest(p_input,0),output_tokens=greatest(p_output,0) where id=p_request;
  update public.ai_usage set api_calls=api_calls+greatest(p_calls,0),input_tokens=input_tokens+greatest(p_input,0),output_tokens=output_tokens+greatest(p_output,0) where user_id=r.user_id and month=r.month;
  -- Only the latest lease holder may release the lock after a stale request returns.
  if not exists(select 1 from public.ai_requests where job_id=r.job_id and created_at>r.created_at) then update public.ai_jobs set lease_until=null where id=r.job_id; end if;
end $$;

create function public.speakrecall_review(p_card uuid,p_event uuid,p_rating text,p_exercise text) returns jsonb language plpgsql security definer set search_path='' as $$
declare c public.cards; h public.review_history; step integer; due timestamptz;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  if p_rating not in ('again','hard','good') or length(p_exercise)>200 then raise exception 'invalid_rating'; end if;
  select * into c from public.cards where id=p_card and user_id=auth.uid() for update;
  if not found then raise exception 'card_not_found'; end if;
  select * into h from public.review_history where user_id=auth.uid() and event_id=p_event;
  if found then
    if h.card_id<>p_card or h.rating<>p_rating then raise exception 'event_conflict'; end if;
    return to_jsonb(h);
  end if;
  step:=case when p_rating='again' then 0 when p_rating='good' then least(c.review_step+1,2) else c.review_step end;
  due:=now()+make_interval(days=>case when p_rating<>'good' then 1 when c.review_step=0 then 1 when c.review_step=1 then 3 else 7 end);
  update public.cards set next_review_at=due,review_step=step where id=c.id;
  insert into public.review_history(user_id,card_id,event_id,exercise_id,rating,next_review_at) values(auth.uid(),c.id,p_event,p_exercise,p_rating,due) returning * into h;
  return to_jsonb(h);
end $$;

revoke execute on function public.speakrecall_profile(),public.speakrecall_card_stamp(),public.speakrecall_month(timestamptz),public.speakrecall_usage(uuid),public.speakrecall_begin_ai(uuid,uuid,uuid,text,text),public.speakrecall_finish_ai(uuid,boolean,jsonb,integer,bigint,bigint),public.speakrecall_review(uuid,uuid,text,text) from public,anon,authenticated;
grant execute on function public.speakrecall_usage(uuid),public.speakrecall_begin_ai(uuid,uuid,uuid,text,text),public.speakrecall_finish_ai(uuid,boolean,jsonb,integer,bigint,bigint) to service_role;
grant execute on function public.speakrecall_review(uuid,uuid,text,text) to authenticated;
commit;
