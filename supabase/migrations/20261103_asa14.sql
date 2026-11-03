begin;
create table public.practice_attempts (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users(id) on delete cascade,
 card_id uuid not null references public.cards(id) on delete cascade,
 event_id uuid not null,
 exercise_id text not null check(length(exercise_id) between 1 and 200),
 input_mode text not null check(input_mode='flashcard'),
 answer text check(answer is null),
 ai_result jsonb check(ai_result is null),
 self_rating text not null check(self_rating in ('again','hard','good')),
 prompt text not null check(length(prompt)<=2000),
 reference text not null check(length(reference)<=2000),
 practiced_at timestamptz not null,
 created_at timestamptz not null default now(),
 unique(user_id,event_id)
);
create index practice_attempts_card_time on public.practice_attempts(user_id,card_id,practiced_at desc);
alter table public.practice_attempts enable row level security;
create policy own_attempts on public.practice_attempts for select to authenticated using(user_id=(select auth.uid()));
revoke all on public.practice_attempts from anon,authenticated;
grant select on public.practice_attempts to authenticated;
grant all on public.practice_attempts to service_role;

create function public.speakrecall_attempts(p_card uuid,p_attempts jsonb,p_complete boolean,p_schedule boolean)
returns void language plpgsql security definer set search_path='' as $$
declare item jsonb; c public.cards; prior public.practice_attempts; last_item jsonb;
begin
 if auth.uid() is null then raise exception 'not_authenticated'; end if;
 if jsonb_typeof(p_attempts) is distinct from 'array' then raise exception 'invalid_attempts'; end if;
 if jsonb_array_length(p_attempts) not between 1 and 7 then raise exception 'invalid_attempts'; end if;
 select * into c from public.cards where id=p_card and user_id=auth.uid() for update;
 if not found then raise exception 'card_not_found'; end if;
 for item in select value from jsonb_array_elements(p_attempts) loop
  if item->>'input_mode' is distinct from 'flashcard' or item->'answer' is distinct from 'null'::jsonb or item->'ai_result' is distinct from 'null'::jsonb then raise exception 'invalid_attempts'; end if;
  select * into prior from public.practice_attempts where user_id=auth.uid() and event_id=(item->>'event_id')::uuid;
  if found then
   if prior.card_id<>p_card or prior.self_rating is distinct from item->>'self_rating' or prior.exercise_id is distinct from item->>'exercise_id' or prior.prompt is distinct from item->>'prompt' or prior.reference is distinct from item->>'reference' then raise exception 'event_conflict'; end if;
  else
   insert into public.practice_attempts(user_id,card_id,event_id,exercise_id,input_mode,answer,ai_result,self_rating,prompt,reference,practiced_at)
   values(auth.uid(),p_card,(item->>'event_id')::uuid,item->>'exercise_id','flashcard',null,null,item->>'self_rating',item->>'prompt',item->>'reference',(item->>'practiced_at')::timestamptz);
  end if;
  last_item:=item;
 end loop;
 if p_complete and p_schedule then
  perform public.speakrecall_review(p_card,(last_item->>'event_id')::uuid,last_item->>'self_rating',last_item->>'exercise_id');
 end if;
end $$;
revoke execute on function public.speakrecall_attempts(uuid,jsonb,boolean,boolean) from public,anon,authenticated;
grant execute on function public.speakrecall_attempts(uuid,jsonb,boolean,boolean) to authenticated;
commit;
