-- Free・Proの上限を plan_limits の表にまとめる。AIカードは月ごと、音声評価は日本時間の1日ごと。
-- Free: 月15枚・音声1日10回（録音の送信は5回まで） / Pro: 月200枚・音声1日50回（録音の送信は20回まで）。
-- 録音の送信は原価が高いため別に数える。iPhoneの端末内認識は録音を送らないので、この上限を使わない。
-- 既存の利用者にも適用され、Freeは月30枚から15枚になる。作成済みのカードは減らない。
-- 音声は voice_entitlements ではなくプランで決まるようになる。20261124_claude_connector.sql、20261126、20261127 の後に適用する。
-- サービス全体の上限はFreeの合計だけに使う。Freeの利用が多くても、Proは止まらない。
begin;
create table if not exists public.plan_limits (
 plan text primary key check(plan in ('free','pro')),
 monthly_cards integer not null check(monthly_cards>=0),
 daily_voice integer not null check(daily_voice>=0),
 daily_recordings integer not null check(daily_recordings>=0)
);
insert into public.plan_limits values('free',15,10,5),('pro',200,50,20) on conflict do nothing;
alter table public.plan_limits enable row level security;
revoke all on public.plan_limits from public,anon,authenticated;
grant all on public.plan_limits to service_role;

create or replace function public.speakrecall_usage(p_user uuid) returns jsonb language sql security definer set search_path='' as $$
  select jsonb_build_object('month',public.speakrecall_month(),'limit',l.monthly_cards,'used',coalesce(u.cards_used,0),'api_calls',coalesce(u.api_calls,0),'input_tokens',coalesce(u.input_tokens,0),'output_tokens',coalesce(u.output_tokens,0))
  from public.profiles p join public.plan_limits l on l.plan=p.plan left join public.ai_usage u on u.user_id=p.user_id and u.month=public.speakrecall_month() where p.user_id=p_user
$$;

-- The functions below keep their bodies; only the monthly number now comes from plan_limits.
create or replace function public.speakrecall_begin_ai_internal(p_user uuid,p_job uuid,p_request uuid,p_stage text,p_hash text) returns jsonb language plpgsql security definer set search_path='' as $$
declare m date:=public.speakrecall_month(); lim integer; used integer; j public.ai_jobs; cached jsonb;
begin
  if p_stage not in ('suggest','materials') or length(p_hash)<>64 then raise exception 'invalid_request'; end if;
  select (select monthly_cards from public.plan_limits l where l.plan=profiles.plan) into lim from public.profiles where user_id=p_user;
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

create or replace function public.speakrecall_save_ai(p_card uuid,p_generation uuid,p_payload jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare c public.cards; j public.ai_jobs; used integer; lim integer; m date=public.speakrecall_month();
begin
 if auth.uid() is null then raise exception 'not_authenticated'; end if;
 if not public.speakrecall_alpha_allowed() then raise exception 'alpha_access_denied'; end if;
 select (select monthly_cards from public.plan_limits l where l.plan=profiles.plan) into lim from public.profiles where user_id=auth.uid() for update;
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

create or replace function public.speakrecall_mcp_queue_material(p_card uuid,p_user uuid)
returns text language plpgsql security definer set search_path='' as $$
declare c public.cards; lim integer; used integer; generation uuid=gen_random_uuid(); m date=public.speakrecall_month();
begin
 -- Same monthly generation allowance as normal AI card registration.
 select (select monthly_cards from public.plan_limits l where l.plan=profiles.plan) into lim from public.profiles where user_id=p_user for update;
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

-- One answer is one evaluation. Sending a recording is counted apart, because it costs far more than the evaluation.
create or replace function public.speakrecall_voice_access(p_user uuid)
returns jsonb language sql security definer set search_path='' as $$
 select coalesce((select jsonb_build_object('enabled',l.daily_voice>0,'daily_limit',l.daily_voice,'daily_recordings',l.daily_recordings,'used_today',
  (select count(*) from public.voice_requests r where r.user_id=p.user_id and r.operation='evaluate' and r.status<>'failed'
   and r.created_at>=(date_trunc('day',now() at time zone 'Asia/Tokyo') at time zone 'Asia/Tokyo')))
  from public.profiles p join public.plan_limits l on l.plan=p.plan where p.user_id=p_user),jsonb_build_object('enabled',false))
$$;
create or replace function public.speakrecall_begin_voice(p_user uuid,p_id uuid,p_operation text,p_hash text,p_reserve integer,p_budget bigint)
returns jsonb language plpgsql security definer set search_path='' as $$
declare cap integer; recordings integer; tier text; m date:=(date_trunc('month',now() at time zone 'UTC'))::date; amount bigint;
 today timestamptz:=date_trunc('day',now() at time zone 'Asia/Tokyo') at time zone 'Asia/Tokyo';
begin
 if p_reserve<=0 or p_reserve>10000 or p_budget<=0 or p_operation not in ('transcribe','evaluate') then return jsonb_build_object('error','voice_budget'); end if;
 select l.daily_voice,l.daily_recordings,l.plan into cap,recordings,tier from public.profiles p join public.plan_limits l on l.plan=p.plan where p.user_id=p_user for update of p;
 if not found or cap<=0 then return jsonb_build_object('error','voice_pro_required'); end if;
 if exists(select 1 from public.voice_requests where id=p_id) then return jsonb_build_object('error','voice_request_used'); end if;
 -- A failed provider call is not a used answer, but every attempt is bounded.
 if (select count(*) from public.voice_requests where user_id=p_user and operation=p_operation and status<>'failed' and created_at>=today)>=(case when p_operation='evaluate' then cap else recordings end)
  then return jsonb_build_object('error',case when p_operation='evaluate' then 'voice_quota' else 'voice_recording_quota' end); end if;
 if (select count(*) from public.voice_requests where user_id=p_user and created_at>=today)>=(cap+recordings)*2
  then return jsonb_build_object('error','voice_quota'); end if;
 if (select count(*) from public.voice_requests where user_id=p_user and created_at>now()-interval '1 minute')>=10 then return jsonb_build_object('error','voice_rate_limit'); end if;
 -- The shared budget protects the free service. Pro is bounded by its own daily limits.
 if tier='free' then
  insert into public.voice_budget(month) values(m) on conflict do nothing;
  select reserved_microusd into amount from public.voice_budget where month=m for update;
  if amount+p_reserve>p_budget then return jsonb_build_object('error','voice_budget'); end if;
  update public.voice_budget set reserved_microusd=reserved_microusd+p_reserve where month=m;
 end if;
 insert into public.voice_requests(id,user_id,operation,payload_hash,reserved_microusd) values(p_id,p_user,p_operation,p_hash,p_reserve);
 return jsonb_build_object('allowed',true);
end;
$$;

create or replace function public.speakrecall_service_cards() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.cards_used>old.cards_used and exists(select 1 from public.profiles where user_id=new.user_id and plan='free') then
  insert into public.service_usage(month) values(new.month) on conflict do nothing;
  update public.service_usage set cards=cards+new.cards_used-old.cards_used
   where month=new.month and cards+new.cards_used-old.cards_used<=(select monthly_cards from public.service_limits where id);
  if not found then raise exception 'service_quota'; end if;
 end if;
 return new;
end $$;

create or replace function public.speakrecall_service_drafts() returns trigger language plpgsql security definer set search_path='' as $$
declare l public.service_limits;
begin
 if new.stage='suggest' then
  select * into l from public.service_limits where id;
  if (select count(*) from public.ai_requests where user_id=new.user_id and stage='suggest' and created_at>now()-interval '1 day')>=l.daily_drafts_per_user
   then raise exception 'request_rate_limit'; end if;
  if exists(select 1 from public.profiles where user_id=new.user_id and plan='pro') then return new; end if;
  insert into public.service_usage(month) values(new.month) on conflict do nothing;
  update public.service_usage set drafts=drafts+1 where month=new.month and drafts<l.monthly_drafts;
  if not found then raise exception 'service_quota'; end if;
 end if;
 return new;
end $$;
revoke execute on function public.speakrecall_service_cards(),public.speakrecall_service_drafts() from public,anon,authenticated;
commit;
