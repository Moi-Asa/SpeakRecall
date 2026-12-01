-- OpenAIの推定費用をドルで予約・精算する台帳。Free・Proそれぞれの月の予算（UTCの月）を守る。
-- APIキーの振り分けはサーバー（backend/app/ai_cost.py）。ここは「どのプランか」と「予算内か」を決める。
-- 枚数・回数の上限（plan_limits・service_limits・voice_budget）はそのまま残り、この予算と両方が効く。
-- 会話の本文・プロンプト・APIキーは保存しない。保存するのは件数・トークン数・推定費用だけ。
-- 20261128_plan_limits.sql の後に適用する。何度実行しても同じ結果になる。
begin;

create table if not exists public.ai_cost_usage (
 month date not null,
 plan text not null check(plan in ('free','pro')),
 reserved_microusd bigint not null default 0 check(reserved_microusd>=0),
 spent_microusd bigint not null default 0 check(spent_microusd>=0),
 primary key(month,plan)
);

create table if not exists public.ai_cost_ledger (
 request_id uuid primary key,
 user_id uuid references auth.users(id) on delete set null,
 month date not null,
 plan text not null check(plan in ('free','pro')),
 feature text not null check(length(feature) between 1 and 40),
 model text not null check(length(model) between 1 and 120),
 status text not null default 'reserved' check(status in ('reserved','succeeded','failed','expired')),
 reserved_microusd bigint not null check(reserved_microusd>0),
 estimated_microusd bigint check(estimated_microusd>=0),
 usage_known boolean not null default false,
 input_tokens bigint check(input_tokens>=0),
 cached_tokens bigint check(cached_tokens>=0),
 output_tokens bigint check(output_tokens>=0),
 audio_seconds numeric(8,2) check(audio_seconds>=0),
 error_code text check(length(error_code)<=60),
 created_at timestamptz not null default now(),
 settled_at timestamptz
);
create index if not exists ai_cost_ledger_month on public.ai_cost_ledger(month,plan);
create index if not exists ai_cost_ledger_open on public.ai_cost_ledger(created_at) where status='reserved';

create table if not exists public.ai_budget_alerts (
 month date not null,
 plan text not null check(plan in ('free','pro')),
 threshold_microusd bigint not null,
 spent_microusd bigint not null,
 created_at timestamptz not null default now(),
 primary key(month,plan,threshold_microusd)
);

alter table public.ai_cost_usage enable row level security;
alter table public.ai_cost_ledger enable row level security;
alter table public.ai_budget_alerts enable row level security;
revoke all on public.ai_cost_usage,public.ai_cost_ledger,public.ai_budget_alerts from public,anon,authenticated;
grant all on public.ai_cost_usage,public.ai_cost_ledger,public.ai_budget_alerts to service_role;

-- 実行前に、最大の想定費用を予約する。プランはサーバーの profiles.plan だけで決める（アプリが送る値は使わない）。
-- p_user が null のときは匿名デモで、Freeとして数える。予算が0以下のProは上限なし。Freeは必ず上限あり。
create or replace function public.speakrecall_reserve_ai_cost(p_request uuid,p_user uuid,p_feature text,p_model text,p_reserve bigint,p_free_budget bigint,p_pro_budget bigint)
returns jsonb language plpgsql security definer set search_path='' as $$
declare tier text; m date:=(date_trunc('month',now() at time zone 'UTC'))::date; budget bigint; u public.ai_cost_usage; stale record;
begin
 if p_reserve<=0 or p_reserve>5000000 or length(coalesce(p_feature,'')) not between 1 and 40 or length(coalesce(p_model,'')) not between 1 and 120 then
  return jsonb_build_object('error','invalid_request');
 end if;
 if exists(select 1 from public.ai_cost_ledger where request_id=p_request) then return jsonb_build_object('error','ai_request_used'); end if;
 if p_user is null then tier:='free';
 else
  select plan into tier from public.profiles where user_id=p_user;
  if not found then return jsonb_build_object('error','unknown_user'); end if;
 end if;
 -- A reservation left open by a crashed process is counted as spent, because the provider call may have happened.
 for stale in update public.ai_cost_ledger set status='expired',estimated_microusd=reserved_microusd,settled_at=now(),error_code='reservation_expired'
  where status='reserved' and created_at<now()-interval '10 minutes' returning month,plan,reserved_microusd loop
  update public.ai_cost_usage set reserved_microusd=greatest(0,reserved_microusd-stale.reserved_microusd),spent_microusd=spent_microusd+stale.reserved_microusd
   where month=stale.month and plan=stale.plan;
 end loop;
 insert into public.ai_cost_usage(month,plan) values(m,tier) on conflict do nothing;
 select * into u from public.ai_cost_usage where month=m and plan=tier for update;
 budget:=case when tier='free' then greatest(coalesce(p_free_budget,0),0) else coalesce(p_pro_budget,0) end;
 if (tier='free' or budget>0) and u.reserved_microusd+u.spent_microusd+p_reserve>budget then
  return jsonb_build_object('error',tier||'_ai_budget','plan',tier);
 end if;
 update public.ai_cost_usage set reserved_microusd=reserved_microusd+p_reserve where month=m and plan=tier;
 insert into public.ai_cost_ledger(request_id,user_id,month,plan,feature,model,reserved_microusd) values(p_request,p_user,m,tier,p_feature,p_model,p_reserve);
 return jsonb_build_object('allowed',true,'plan',tier);
end $$;

-- 実行後に精算する。使用量が分からないときは予約した額を使ったものとして数える。二度目の呼び出しは何もしない。
create or replace function public.speakrecall_settle_ai_cost(p_request uuid,p_success boolean,p_cost bigint,p_usage jsonb,p_error text,p_free_alert bigint,p_pro_alert bigint)
returns jsonb language plpgsql security definer set search_path='' as $$
declare l public.ai_cost_ledger; cost bigint; spent bigint; threshold bigint; alerted boolean:=false;
begin
 select * into l from public.ai_cost_ledger where request_id=p_request for update;
 if not found or l.status<>'reserved' then return jsonb_build_object('settled',false); end if;
 cost:=greatest(coalesce(p_cost,l.reserved_microusd),0);
 update public.ai_cost_ledger set status=case when p_success then 'succeeded' else 'failed' end,estimated_microusd=cost,settled_at=now(),
  usage_known=coalesce((p_usage->>'usage_known')::boolean,false),
  input_tokens=(p_usage->>'input_tokens')::bigint,cached_tokens=(p_usage->>'cached_tokens')::bigint,output_tokens=(p_usage->>'output_tokens')::bigint,
  audio_seconds=(p_usage->>'audio_seconds')::numeric,model=coalesce(nullif(p_usage->>'model',''),model),error_code=left(p_error,60)
  where request_id=p_request;
 update public.ai_cost_usage set reserved_microusd=greatest(0,reserved_microusd-l.reserved_microusd),spent_microusd=spent_microusd+cost
  where month=l.month and plan=l.plan returning spent_microusd into spent;
 threshold:=case when l.plan='free' then p_free_alert else p_pro_alert end;
 if coalesce(threshold,0)>0 and spent>=threshold then
  insert into public.ai_budget_alerts(month,plan,threshold_microusd,spent_microusd) values(l.month,l.plan,threshold,spent) on conflict do nothing;
  alerted:=found;
 end if;
 return jsonb_build_object('settled',true,'plan',l.plan,'spent_microusd',spent,'alert',alerted);
end $$;

-- 管理者向けの集計。SQL Editorで select public.speakrecall_ai_cost_report(); と実行する（アプリからは呼べない）。
-- 金額はトークン数と単価からの推定で、OpenAIの請求額ではない。請求額はOpenAIの管理画面で確認する。
create or replace function public.speakrecall_ai_cost_report(p_month date default null)
returns jsonb language sql security definer set search_path='' as $$
 with m as (select coalesce(p_month,(date_trunc('month',now() at time zone 'UTC'))::date) as month),
 l as (select l.* from public.ai_cost_ledger l,m where l.month=m.month),
 days as (select greatest(1,least(extract(day from now() at time zone 'UTC')::int,
   extract(day from (m.month+interval '1 month'-interval '1 day'))::int)) as elapsed,
   extract(day from (m.month+interval '1 month'-interval '1 day'))::int as total from m)
 select jsonb_build_object(
  'month',(select month from m),
  'note','推定費用（USD）。OpenAIの請求額とは別。',
  'plans',coalesce((select jsonb_object_agg(u.plan,jsonb_build_object('spent_usd',round(u.spent_microusd/1e6,4),'reserved_usd',round(u.reserved_microusd/1e6,4)))
    from public.ai_cost_usage u,m where u.month=m.month),'{}'),
  'total_usd',coalesce((select round(sum(estimated_microusd)/1e6,4) from l),0),
  'daily_average_usd',coalesce((select round(sum(estimated_microusd)/1e6/(select elapsed from days),4) from l),0),
  'projected_month_usd',coalesce((select round(sum(estimated_microusd)/1e6/(select elapsed from days)*(select total from days),2) from l),0),
  'by_feature',coalesce((select jsonb_object_agg(feature,usd) from (select feature,round(sum(estimated_microusd)/1e6,4) usd from l group by feature) x),'{}'),
  'by_model',coalesce((select jsonb_object_agg(model,usd) from (select model,round(sum(estimated_microusd)/1e6,4) usd from l group by model) x),'{}'),
  'errors',(select count(*) from l where status in ('failed','expired')),
  'error_codes',coalesce((select jsonb_object_agg(error_code,n) from (select error_code,count(*) n from l where error_code is not null group by error_code) x),'{}'),
  'users',coalesce((select jsonb_object_agg(plan,n) from (select plan,count(distinct user_id) n from l where user_id is not null group by plan) x),'{}'),
  'pro_average_per_user_usd',(select round(sum(estimated_microusd)/1e6/nullif(count(distinct user_id),0),4) from l where plan='pro'),
  'top_users',coalesce((select jsonb_agg(x) from (select user_id,plan,round(sum(estimated_microusd)/1e6,4) usd,count(*) requests from l where user_id is not null
    group by user_id,plan order by sum(estimated_microusd) desc limit 20) x),'[]'),
  'alerts',coalesce((select jsonb_agg(jsonb_build_object('plan',a.plan,'threshold_usd',a.threshold_microusd/1e6,'spent_usd',round(a.spent_microusd/1e6,4),'at',a.created_at))
    from public.ai_budget_alerts a,m where a.month=m.month),'[]'))
$$;

revoke all on function public.speakrecall_reserve_ai_cost(uuid,uuid,text,text,bigint,bigint,bigint),
 public.speakrecall_settle_ai_cost(uuid,boolean,bigint,jsonb,text,bigint,bigint),
 public.speakrecall_ai_cost_report(date) from public,anon,authenticated;
grant execute on function public.speakrecall_reserve_ai_cost(uuid,uuid,text,text,bigint,bigint,bigint),
 public.speakrecall_settle_ai_cost(uuid,boolean,bigint,jsonb,text,bigint,bigint),
 public.speakrecall_ai_cost_report(date) to service_role;
commit;
