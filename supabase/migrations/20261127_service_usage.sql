-- アカウントを削除しても、その月にサービス全体で使ったAIの量が減らないようにする。
-- 合計だけを残し、利用者を特定する情報は持たない。20261126_public_limits.sql の後に適用する。
begin;
create table if not exists public.service_usage (
 month date primary key,
 cards integer not null default 0 check(cards>=0),
 drafts integer not null default 0 check(drafts>=0)
);
alter table public.service_usage enable row level security;
revoke all on public.service_usage from public,anon,authenticated;
grant all on public.service_usage to service_role;
insert into public.service_usage(month,cards,drafts) select public.speakrecall_month(),
 coalesce((select sum(cards_used) from public.ai_usage where month=public.speakrecall_month()),0),
 (select count(*) from public.ai_requests where month=public.speakrecall_month() and stage='suggest') on conflict do nothing;

create or replace function public.speakrecall_service_cards() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.cards_used>old.cards_used then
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
  insert into public.service_usage(month) values(new.month) on conflict do nothing;
  update public.service_usage set drafts=drafts+1 where month=new.month and drafts<l.monthly_drafts;
  if not found then raise exception 'service_quota'; end if;
 end if;
 return new;
end $$;
revoke execute on function public.speakrecall_service_cards(),public.speakrecall_service_drafts() from public,anon,authenticated;
commit;
