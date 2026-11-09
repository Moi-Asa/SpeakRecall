begin;
alter table public.cards add column if not exists mastery_level text not null default 'learning' check(mastery_level in ('learning','practicing','mastering'));
alter table public.cards add column if not exists mastery_success_days integer not null default 0 check(mastery_success_days>=0);
alter table public.cards add column if not exists mastery_failure_sessions integer not null default 0 check(mastery_failure_sessions>=0);
alter table public.cards add column if not exists mastery_last_success_day date;
alter table public.practice_attempts add column if not exists is_recalled boolean;
alter table public.practice_attempts add column if not exists session_id uuid;
alter table public.practice_attempts drop constraint if exists practice_attempts_self_rating_check;
alter table public.practice_attempts add constraint practice_attempts_self_rating_check check(self_rating in ('again','hard','good','recalled','not_yet'));
alter table public.review_history drop constraint if exists review_history_rating_check;
alter table public.review_history add constraint review_history_rating_check check(rating in ('again','hard','good','recalled','not_yet'));
create table if not exists public.review_sessions (
 user_id uuid not null references auth.users(id) on delete cascade,
 session_id uuid not null, card_id uuid not null references public.cards(id) on delete cascade,
 completed boolean not null default false, scheduled boolean not null,
 is_recalled boolean, completed_at timestamptz,
 primary key(user_id,session_id)
);
alter table public.review_sessions enable row level security;
drop policy if exists own_sessions on public.review_sessions;
create policy own_sessions on public.review_sessions for select to authenticated using(user_id=(select auth.uid()));
revoke all on public.review_sessions from public,anon,authenticated;
grant select on public.review_sessions to authenticated;
grant all on public.review_sessions to service_role;

create or replace function public.speakrecall_attempts_v3(p_card uuid,p_attempts jsonb,p_complete boolean,p_schedule boolean)
returns void language plpgsql security definer set search_path='' as $$
declare c public.cards; s public.review_sessions; item jsonb; old public.practice_attempts;
 sid uuid; success boolean; today date=(now() at time zone 'Asia/Tokyo')::date;
 success_threshold constant integer=2; failure_threshold constant integer=2;
begin
 if auth.uid() is null then raise exception 'not_authenticated'; end if;
 if not public.speakrecall_alpha_allowed() then raise exception 'alpha_access_denied'; end if;
 if jsonb_typeof(p_attempts) is distinct from 'array' then raise exception 'invalid_attempts'; end if;
 if jsonb_array_length(p_attempts) not between 1 and 3 or p_complete is null or p_schedule is null then raise exception 'invalid_attempts'; end if;
 select * into c from public.cards where id=p_card and user_id=auth.uid() for update;
 if not found then raise exception 'card_not_found'; end if;
 sid=(p_attempts->0->>'session_id')::uuid;
 if sid is null then raise exception 'invalid_attempts'; end if;
 select * into s from public.review_sessions where user_id=auth.uid() and session_id=sid;
 if found and (s.card_id<>p_card or s.scheduled<>p_schedule) then raise exception 'event_conflict'; end if;
 for item in select value from jsonb_array_elements(p_attempts) loop
  if item->>'session_id' is distinct from sid::text or jsonb_typeof(item->'is_recalled') is distinct from 'boolean' or item->>'self_rating' is distinct from (case when (item->>'is_recalled')::boolean then 'recalled' else 'not_yet' end) then raise exception 'invalid_attempts'; end if;
  select * into old from public.practice_attempts where user_id=auth.uid() and event_id=(item->>'event_id')::uuid;
  if found and (old.session_id is distinct from sid or old.is_recalled is distinct from (item->>'is_recalled')::boolean or old.practiced_at is distinct from (item->>'practiced_at')::timestamptz) then raise exception 'event_conflict'; end if;
  if s.completed and not found then raise exception 'event_conflict'; end if;
  if item->>'question_id' is null then
   if item->>'exercise_id' in (c.id::text||'-sentence',c.id::text||'-manual') then
    if item->>'reference' is distinct from c.english or item->>'prompt' is distinct from c.japanese then raise exception 'invalid_question'; end if;
   elsif not exists(select 1 from jsonb_array_elements(coalesce(c.materials->'variations','[]'::jsonb)) with ordinality q(v,n) where item->>'exercise_id'=c.id::text||'-variation-'||(n-1)::text and item->>'reference'=v->>'reference' and item->>'prompt'=v->>'prompt')
    and not exists(select 1 from jsonb_array_elements(coalesce(c.materials->'conversations',jsonb_build_array(c.materials->'conversation_practice'),'[]'::jsonb)) with ordinality q(v,n) where item->>'exercise_id'=c.id::text||'-conversation-'||(n-1)::text and item->>'reference'=v->>'reference' and item->>'prompt'=v->>'prompt') then raise exception 'invalid_question'; end if;
  end if;
 end loop;
 if (select count(distinct x->>'event_id') from jsonb_array_elements(p_attempts) x)<>jsonb_array_length(p_attempts) then raise exception 'invalid_attempts'; end if;
 insert into public.review_sessions(user_id,session_id,card_id,scheduled) values(auth.uid(),sid,p_card,p_schedule) on conflict do nothing;
 -- Reuse owned question/tag/legacy validations. Schedule is exclusively session-level below.
 perform public.speakrecall_attempts_v2(p_card,p_attempts,false,false);
 for item in select value from jsonb_array_elements(p_attempts) loop
  update public.practice_attempts set is_recalled=(item->>'is_recalled')::boolean,session_id=sid where user_id=auth.uid() and event_id=(item->>'event_id')::uuid;
 end loop;
 if (select count(*) from public.practice_attempts where user_id=auth.uid() and session_id=sid)<>jsonb_array_length(p_attempts) then raise exception 'event_conflict'; end if;
 if p_complete and not coalesce(s.completed,false) then
  select bool_and(is_recalled) into success from public.practice_attempts where user_id=auth.uid() and session_id=sid;
  update public.review_sessions set completed=true,is_recalled=success,completed_at=now() where user_id=auth.uid() and session_id=sid;
  if p_schedule then
   if c.mastery_level='learning' then
    c.mastery_level='practicing';c.mastery_success_days=0;c.mastery_failure_sessions=0;c.mastery_last_success_day=null;
   elsif c.mastery_level='practicing' then
    if not success then c.mastery_success_days=0;c.mastery_last_success_day=null;
    elsif c.mastery_last_success_day is distinct from today then c.mastery_success_days=c.mastery_success_days+1;c.mastery_last_success_day=today; end if;
    if c.mastery_success_days>=success_threshold then c.mastery_level='mastering'; end if;
   else
    c.mastery_failure_sessions=case when success then 0 else c.mastery_failure_sessions+1 end;
    if c.mastery_failure_sessions>=failure_threshold then c.mastery_level='practicing';c.mastery_success_days=0;c.mastery_failure_sessions=0;c.mastery_last_success_day=null; end if;
   end if;
   c.next_review_at=now()+make_interval(days=>case when not success or c.review_step=0 then 1 when c.review_step=1 then 3 else 7 end);
   c.review_step=case when success then least(c.review_step+1,2) else 0 end;
   update public.cards set mastery_level=c.mastery_level,mastery_success_days=c.mastery_success_days,mastery_failure_sessions=c.mastery_failure_sessions,mastery_last_success_day=c.mastery_last_success_day,next_review_at=c.next_review_at,review_step=c.review_step where id=p_card;
   insert into public.review_history(user_id,card_id,event_id,exercise_id,rating,next_review_at) values(auth.uid(),p_card,sid,p_attempts->-1->>'exercise_id',case when success then 'recalled' else 'not_yet' end,c.next_review_at);
  end if;
 end if;
end $$;
revoke all on function public.speakrecall_attempts_v3(uuid,jsonb,boolean,boolean) from public,anon,service_role;
grant execute on function public.speakrecall_attempts_v3(uuid,jsonb,boolean,boolean) to authenticated;
commit;
