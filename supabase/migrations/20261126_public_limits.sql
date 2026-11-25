-- 一般登録に備えた、サービス全体のAI上限。1人あたりの月間AI枠（無料30・Pro300）は変えない。
-- 適用しただけでは登録は開かない。上限の変更は service_limits の1行を更新する。
begin;
create table if not exists public.service_limits (
 id boolean primary key default true check(id),
 monthly_cards integer not null default 3000 check(monthly_cards>=0),
 monthly_drafts integer not null default 15000 check(monthly_drafts>=0),
 daily_drafts_per_user integer not null default 60 check(daily_drafts_per_user>=0)
);
insert into public.service_limits(id) values(true) on conflict do nothing;
alter table public.service_limits enable row level security;
revoke all on public.service_limits from public,anon,authenticated;
grant all on public.service_limits to service_role;
create index if not exists ai_usage_month on public.ai_usage(month);
create index if not exists ai_requests_month_stage on public.ai_requests(month,stage);

-- Every path that charges a card raises cards_used, so one trigger covers the app, ChatGPT and older routes.
create or replace function public.speakrecall_service_cards() returns trigger language plpgsql security definer set search_path='' as $$
declare cap integer; total bigint;
begin
 if new.cards_used>coalesce(old.cards_used,0) then
  perform pg_advisory_xact_lock(161605);
  select monthly_cards into cap from public.service_limits where id;
  select coalesce(sum(cards_used),0) into total from public.ai_usage where month=new.month and user_id<>new.user_id;
  if total+new.cards_used>cap then raise exception 'service_quota'; end if;
 end if;
 return new;
end $$;
drop trigger if exists service_cards on public.ai_usage;
create trigger service_cards before update on public.ai_usage for each row execute function public.speakrecall_service_cards();

-- Suggestions cost no card, so they need their own ceiling. Materials are already bounded by cards and attempts.
create or replace function public.speakrecall_service_drafts() returns trigger language plpgsql security definer set search_path='' as $$
declare l public.service_limits;
begin
 if new.stage='suggest' then
  perform pg_advisory_xact_lock(161606);
  select * into l from public.service_limits where id;
  if (select count(*) from public.ai_requests where user_id=new.user_id and stage='suggest' and created_at>now()-interval '1 day')>=l.daily_drafts_per_user
   then raise exception 'request_rate_limit'; end if;
  if (select count(*) from public.ai_requests where month=new.month and stage='suggest')>=l.monthly_drafts
   then raise exception 'service_quota'; end if;
 end if;
 return new;
end $$;
drop trigger if exists service_drafts on public.ai_requests;
create trigger service_drafts before insert on public.ai_requests for each row execute function public.speakrecall_service_drafts();
revoke execute on function public.speakrecall_service_cards(),public.speakrecall_service_drafts() from public,anon,authenticated;
commit;
