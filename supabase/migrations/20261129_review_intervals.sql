-- 復習の間隔を 1→3→7→14→30→60→120日 に延ばす。
-- 1回の復習で「まだ」が続いた数だけ戻る: 1回なら1段、2連続なら2段、3連続以上なら最初。
-- 最後に2回続けて言えたら戻った段階の日数、そうでなければ翌日に出す。
-- 変更は review_step の範囲と、speakrecall_attempts_v3 の次回日の計算だけ。過去の記録と今の予定は変えない。
-- 同じ規則が shared/domain/reviewSchedule.ts にある。何度適用してもよい。
begin;
-- 名前に頼らず、review_step の古い範囲をすべて外してから付け直す。
do $$ declare old text; begin
 for old in select conname from pg_constraint where conrelid='public.cards'::regclass and contype='c' and pg_get_constraintdef(oid) like '%review_step%' loop
  execute format('alter table public.cards drop constraint %I',old);
 end loop;
end $$;
alter table public.cards add constraint cards_review_step_check check(review_step between 0 and 6);
create or replace function public.speakrecall_attempts_v3(p_card uuid,p_attempts jsonb,p_complete boolean,p_schedule boolean)
returns void language plpgsql security definer set search_path='' as $$
declare c public.cards; s public.review_sessions; item jsonb; old public.practice_attempts;
 sid uuid; success boolean; today date=(now() at time zone 'Asia/Tokyo')::date;
 success_threshold constant integer=2; failure_threshold constant integer=2;
 review_days constant integer[]=array[1,3,7,14,30,60,120];
 misses integer=0; run integer=0; recovered boolean; next_days integer;
begin
 if auth.uid() is null then raise exception 'not_authenticated'; end if;
 if not public.speakrecall_alpha_allowed() then raise exception 'alpha_access_denied'; end if;
 if jsonb_typeof(p_attempts) is distinct from 'array' then raise exception 'invalid_attempts'; end if;
 if jsonb_array_length(p_attempts) not between 1 and 4 or p_complete is null or p_schedule is null then raise exception 'invalid_attempts'; end if;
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
   for item in select value from jsonb_array_elements(p_attempts) with ordinality as answers(value,place) order by place loop
    run=case when (item->>'is_recalled')::boolean then 0 else run+1 end;
    misses=greatest(misses,run);
   end loop;
   recovered=misses>0 and jsonb_array_length(p_attempts)>2 and (p_attempts->-1->>'is_recalled')::boolean and (p_attempts->-2->>'is_recalled')::boolean;
   if misses=0 then
    next_days=review_days[c.review_step+1];c.review_step=least(c.review_step+1,6);
   else
    c.review_step=case when misses>=3 then 0 else greatest(c.review_step-misses,0) end;
    next_days=case when recovered then review_days[c.review_step+1] else 1 end;
   end if;
   c.next_review_at=now()+make_interval(days=>next_days);
   update public.cards set mastery_level=c.mastery_level,mastery_success_days=c.mastery_success_days,mastery_failure_sessions=c.mastery_failure_sessions,mastery_last_success_day=c.mastery_last_success_day,next_review_at=c.next_review_at,review_step=c.review_step where id=p_card;
   insert into public.review_history(user_id,card_id,event_id,exercise_id,rating,next_review_at) values(auth.uid(),p_card,sid,p_attempts->-1->>'exercise_id',case when success then 'recalled' else 'not_yet' end,c.next_review_at);
  end if;
 end if;
end $$;
revoke all on function public.speakrecall_attempts_v3(uuid,jsonb,boolean,boolean) from public,anon,service_role;
grant execute on function public.speakrecall_attempts_v3(uuid,jsonb,boolean,boolean) to authenticated;
commit;
