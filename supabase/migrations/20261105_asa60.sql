begin;
-- No backfill: unknown historical conditions remain null.
alter table public.practice_attempts add column if not exists practice_methods jsonb check(practice_methods is null or jsonb_typeof(practice_methods)='array');
alter table public.practice_attempts add column if not exists recall_context text check(recall_context is null or recall_context in ('independent','after_reference'));
create or replace function public.speakrecall_valid_methods(m jsonb) returns boolean language plpgsql immutable set search_path='' as $$
begin
 if m is null or m='null'::jsonb then return true; end if;
 if jsonb_typeof(m)<>'array' then return false; end if;
 if jsonb_array_length(m)>3 then return false; end if;
 if exists(select 1 from jsonb_array_elements_text(m) s where s not in ('transformation','expansion','context') or s is null) then return false; end if;
 return (select count(*)=count(distinct s) from jsonb_array_elements_text(m) s);
end $$;
revoke all on function public.speakrecall_valid_methods(jsonb) from public,anon,authenticated;
create or replace function public.speakrecall_attempts_v2(p_card uuid,p_attempts jsonb,p_complete boolean,p_schedule boolean)
returns void language plpgsql security definer set search_path='' as $$
declare c public.cards; item jsonb; q jsonb; qid text; cat text; tags jsonb; old public.practice_attempts; records jsonb='[]'::jsonb; found_count integer; methods jsonb; recall text;
begin
 if auth.uid() is null then raise exception 'not_authenticated'; end if;
 if not public.speakrecall_alpha_allowed() then raise exception 'alpha_access_denied'; end if;
 if jsonb_typeof(p_attempts) is distinct from 'array' then raise exception 'invalid_attempts'; end if;
 if jsonb_array_length(p_attempts) not between 1 and 5 then raise exception 'invalid_attempts'; end if;
 select * into c from public.cards where id=p_card and user_id=auth.uid() for update;
 if not found then raise exception 'card_not_found'; end if;
 for item in select value from jsonb_array_elements(p_attempts) loop
  qid=item->>'question_id';cat=item->>'category';tags=null;methods=null;recall=item->>'recall_context';
  if recall is not null and recall not in ('independent','after_reference') then raise exception 'invalid_question'; end if;
  if qid is not null then
   if cat not in ('application','conversation') or cat is null then raise exception 'invalid_question'; end if;
   select count(*) into found_count from jsonb_array_elements(coalesce(nullif(c.materials->case when cat='application' then 'variations' else 'conversations' end,'null'::jsonb),'[]'::jsonb)) x where x->>'question_id'=qid;
   if found_count<>1 then raise exception 'invalid_question'; end if;
   select x into q from jsonb_array_elements(c.materials->case when cat='application' then 'variations' else 'conversations' end) x where x->>'question_id'=qid;
   if q->>'category' is distinct from cat or item->>'exercise_id' is distinct from c.id::text||'-'||qid or q->>'prompt' is distinct from item->>'prompt' or q->>'reference' is distinct from item->>'reference' then raise exception 'invalid_question'; end if;
   methods=nullif(q->'practiceMethods','null'::jsonb);
   if methods is not null and not public.speakrecall_valid_methods(methods) then raise exception 'invalid_question'; end if;
   if nullif(item->'practiceMethods','null'::jsonb) is not null and item->'practiceMethods' is distinct from methods then raise exception 'invalid_question'; end if;
   tags=nullif(q->'grammar','null'::jsonb);
   if cat='application' and tags is null and coalesce(c.materials->>'exerciseVersion','')<>'2' then raise exception 'invalid_grammar'; end if;
   if not public.speakrecall_valid_grammar(tags) or nullif(item->'grammar','null'::jsonb) is distinct from tags then raise exception 'invalid_grammar'; end if;
  else
   -- Legacy/original questions carry no invented grammatical analysis.
   if item->>'category' is not null or nullif(item->'grammar','null'::jsonb) is not null then raise exception 'invalid_question'; end if;
   qid=item->>'exercise_id';cat=case when qid like c.id::text||'-variation-%' then 'application' when qid like c.id::text||'-conversation-%' or qid=c.id::text||'-transfer' then 'conversation' else 'original' end;
  end if;
  select * into old from public.practice_attempts where user_id=auth.uid() and event_id=(item->>'event_id')::uuid;
  if found and old.question_id is not null and (old.question_id is distinct from qid or old.category is distinct from cat or old.grammar is distinct from tags or old.practice_methods is distinct from methods or old.recall_context is distinct from recall) then raise exception 'event_conflict'; end if;
  records=records||jsonb_build_array(item||jsonb_build_object('question_id',qid,'category',cat,'grammar',tags,'practiceMethods',methods,'recall_context',recall));
 end loop;
 -- Existing owned/idempotent save logic updates the schedule once, on final completion only.
 perform public.speakrecall_attempts(p_card,p_attempts,p_complete,p_schedule);
 for item in select value from jsonb_array_elements(records) loop
  update public.practice_attempts set question_id=item->>'question_id',category=item->>'category',grammar=nullif(item->'grammar','null'::jsonb),practice_methods=nullif(item->'practiceMethods','null'::jsonb),recall_context=item->>'recall_context' where user_id=auth.uid() and card_id=p_card and event_id=(item->>'event_id')::uuid;
 end loop;
end $$;
revoke all on function public.speakrecall_attempts_v2(uuid,jsonb,boolean,boolean) from public,anon,service_role;
grant execute on function public.speakrecall_attempts_v2(uuid,jsonb,boolean,boolean) to authenticated;
commit;
