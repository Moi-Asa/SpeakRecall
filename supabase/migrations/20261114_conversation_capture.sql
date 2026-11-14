-- Conversation-end capture: at most three selected phrases, all-or-nothing.
-- Requires 20261114_asa82.sql. No new AI calls and no transcript storage.
begin;
create or replace function public.speakrecall_mcp_save_conversation(p_token_hash text,p_resource text,p_items jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare t public.mcp_tokens; item jsonb; result jsonb; results jsonb='[]'::jsonb;
 n integer=0; saved integer=0; duplicates integer=0; failure_status text;
begin
 select * into t from public.mcp_tokens where token_hash=p_token_hash and resource=p_resource and expires_at>now() for share;
 if not found then return jsonb_build_object('status','unauthorized'); end if;
 if p_items is null or jsonb_typeof(p_items)<>'array' then return jsonb_build_object('status','invalid_input'); end if;
 if jsonb_array_length(p_items)>3 then return jsonb_build_object('status','invalid_input'); end if;
 -- Validate all candidates before touching any cards. Model evidence is bounded,
 -- but its semantic truth still requires conversation-quality evaluation.
 for item in select value from jsonb_array_elements(p_items) loop
  if jsonb_typeof(item)<>'object' then return jsonb_build_object('status','invalid_input'); end if;
  if not(item ?& array['english','japanese','reason','user_expression','learning_point'])
   or exists(select 1 from jsonb_object_keys(item) k where k not in ('english','japanese','context','target_expression','reason','user_expression','learning_point'))
   or exists(select 1 from jsonb_each(item) v where jsonb_typeof(v.value)<>'string')
   then return jsonb_build_object('status','invalid_input'); end if;
  if length(btrim(item->>'english')) not between 1 and 2000
   or length(btrim(item->>'japanese')) not between 1 and 1000
   or length(coalesce(item->>'context',''))>500 or length(coalesce(item->>'target_expression',''))>200
   or length(btrim(item->>'user_expression')) not between 1 and 300
   or length(btrim(item->>'learning_point')) not between 1 and 160
   or item->>'reason' not in ('requested_expression','actual_correction','natural_alternative')
   then return jsonb_build_object('status','invalid_input'); end if;
  if item->>'reason'<>'requested_expression' and lower(regexp_replace(btrim(item->>'english'),'\s+',' ','g'))=lower(regexp_replace(btrim(item->>'user_expression'),'\s+',' ','g'))
   then return jsonb_build_object('status','invalid_input'); end if;
 end loop;
 if (select count(*) from (select distinct lower(regexp_replace(btrim(v->>'english'),'\s+',' ','g')),regexp_replace(btrim(v->>'japanese'),'\s+',' ','g') from jsonb_array_elements(p_items) v) unique_items)<>jsonb_array_length(p_items)
 then return jsonb_build_object('status','invalid_input'); end if;
 perform pg_advisory_xact_lock(hashtextextended(t.user_id::text,82));
 -- Nested transaction rolls back earlier saves if any later item hits a quota,
 -- deletion tombstone, or another failure. A lost response is safely retryable.
 begin
  for item in select value from jsonb_array_elements(p_items) loop
   result=public.speakrecall_mcp_save(p_token_hash,p_resource,item-'user_expression'-'learning_point');
   if result->>'status' not in ('saved','duplicate') then
    failure_status=coalesce(result->>'status','error');raise exception using errcode='P8201',message='capture_not_committed';
   end if;
   if result->>'status'='saved' then
    update public.cards set import_metadata=coalesce(import_metadata,'{}'::jsonb)||jsonb_build_object(
     'capture_mode','conversation_end','user_expression',item->>'user_expression','learning_point',item->>'learning_point')
     where id=(result->>'card_id')::uuid and user_id=t.user_id;
    saved=saved+1;
   else duplicates=duplicates+1;
   end if;
   results=results||jsonb_build_array(jsonb_build_object('index',n,'status',result->>'status','card_id',result->>'card_id'));
   n=n+1;
  end loop;
 exception when sqlstate 'P8201' then
  return jsonb_build_object('status',failure_status,'saved',0,'items','[]'::jsonb,'message','会話のフレーズは保存されていません。内容・利用上限を確認し、同じ内容で再試行してください。');
 end;
 return jsonb_build_object('status','completed','saved',saved,'duplicates',duplicates,'items',results);
end $$;
revoke execute on function public.speakrecall_mcp_save_conversation(text,text,jsonb) from public,anon,authenticated;
grant execute on function public.speakrecall_mcp_save_conversation(text,text,jsonb) to service_role;
commit;
