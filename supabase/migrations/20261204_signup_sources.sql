-- Web版の流入元（UTMなど）を、新しく登録したアカウントに1回だけ結びつける。外部の解析サービスは使わない。
-- 記録できるのは登録から2日以内のアカウントだけ。もとからいる人がUTM付きのURLを開いても付け替わらない。
-- アカウントを削除すると一緒に消える。集計は管理者がSQL Editorで speakrecall_signup_source_report() を実行する。
-- 20261202_app_store_subscriptions.sql の後に適用する。何度実行しても同じ結果になる。
begin;
create table if not exists public.signup_sources (
 user_id uuid primary key references auth.users(id) on delete cascade,
 source text check(length(source) between 1 and 100),
 medium text check(length(medium) between 1 and 100),
 campaign text check(length(campaign) between 1 and 100),
 content text check(length(content) between 1 and 100),
 term text check(length(term) between 1 and 100),
 referrer_tag text check(length(referrer_tag) between 1 and 40),
 landing_path text check(length(landing_path) between 1 and 200),
 first_seen_at timestamptz,
 created_at timestamptz not null default now()
);
alter table public.signup_sources enable row level security;
revoke all on public.signup_sources from public,anon,authenticated;
grant all on public.signup_sources to service_role;

-- Called with the signed-in user's session; the account is auth.uid(), never a value from the request.
create or replace function public.speakrecall_record_signup_source(p_source text,p_medium text,p_campaign text,p_content text,p_term text,
 p_referrer text,p_landing text,p_first_seen timestamptz)
returns text language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid(); joined timestamptz;
begin
 if me is null then raise exception 'not_authenticated'; end if;
 if coalesce(p_source,p_medium,p_campaign,p_content,p_term,p_referrer) is null then return 'empty'; end if;
 select created_at into joined from auth.users where id=me;
 if joined is null or joined<now()-interval '2 days' then return 'existing_account'; end if;
 insert into public.signup_sources(user_id,source,medium,campaign,content,term,referrer_tag,landing_path,first_seen_at)
  values(me,left(p_source,100),left(p_medium,100),left(p_campaign,100),left(p_content,100),left(p_term,100),left(p_referrer,40),left(p_landing,200),
   case when p_first_seen between joined-interval '31 days' and now() then p_first_seen end)
  on conflict(user_id) do nothing;
 return case when found then 'recorded' else 'already_recorded' end;
end $$;

-- 管理者向け: 流入元ごとの登録数と、そのうち購入した人・今Proの人。
create or replace function public.speakrecall_signup_source_report(p_since date default null)
returns table(source text,medium text,campaign text,signups bigint,purchased bigint,pro_now bigint)
language sql security definer set search_path='' as $$
 select coalesce(s.source,'(なし)'),coalesce(s.medium,'(なし)'),coalesce(s.campaign,'(なし)'),count(*),
  count(*) filter(where exists(select 1 from public.app_store_subscriptions a where a.user_id=s.user_id)),
  count(*) filter(where p.plan='pro' and not p.manual_pro)
 from public.signup_sources s left join public.profiles p on p.user_id=s.user_id
 where p_since is null or s.created_at>=p_since
 group by 1,2,3 order by 4 desc
$$;

revoke all on function public.speakrecall_record_signup_source(text,text,text,text,text,text,text,timestamptz),
 public.speakrecall_signup_source_report(date) from public,anon,authenticated;
grant execute on function public.speakrecall_record_signup_source(text,text,text,text,text,text,text,timestamptz) to authenticated;
grant execute on function public.speakrecall_signup_source_report(date) to service_role;
commit;
