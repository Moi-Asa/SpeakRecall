-- ChatGPT imports: save first, queue the existing material worker atomically.
-- Applies only to new imports. Existing cards are not bulk-generated.
begin;
create or replace function public.speakrecall_mcp_queue_material(p_card uuid,p_user uuid)
returns text language plpgsql security definer set search_path='' as $$
declare c public.cards; lim integer; used integer; generation uuid=gen_random_uuid(); m date=public.speakrecall_month();
begin
 -- Same monthly generation allowance as normal AI card registration.
 select case when plan='pro' then 300 else 30 end into lim from public.profiles where user_id=p_user for update;
 if not found then return 'unavailable'; end if;
 select * into c from public.cards where id=p_card and user_id=p_user and import_source='chatgpt' for update;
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
revoke all on function public.speakrecall_mcp_queue_material(uuid,uuid) from public,anon,authenticated;
grant execute on function public.speakrecall_mcp_queue_material(uuid,uuid) to service_role;

create or replace function public.speakrecall_mcp_save(p_token_hash text,p_resource text,p_payload jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare t public.mcp_tokens; r public.mcp_receipts; c uuid; fp text; e text; j text; generation_state text;
begin
 -- Revocation and expiry are rechecked inside the saving transaction.
 select * into t from public.mcp_tokens where token_hash=p_token_hash and resource=p_resource and expires_at>now() for share;
 if not found then return jsonb_build_object('status','unauthorized'); end if;
 if p_payload is null or jsonb_typeof(p_payload)<>'object' then return jsonb_build_object('status','invalid_input'); end if;
 if not(p_payload ? 'english' and p_payload ? 'japanese')
 or exists(select 1 from jsonb_object_keys(p_payload) k where k not in ('english','japanese','context','target_expression','reason'))
 or exists(select 1 from jsonb_each(p_payload) v where jsonb_typeof(v.value)<>'string')
 then return jsonb_build_object('status','invalid_input'); end if;
 e=btrim(p_payload->>'english'); j=btrim(p_payload->>'japanese');
 if length(e) not between 1 and 2000 or length(j) not between 1 and 1000
 or length(coalesce(p_payload->>'context',''))>500 or length(coalesce(p_payload->>'target_expression',''))>200
 or length(coalesce(p_payload->>'reason',''))>200 then return jsonb_build_object('status','invalid_input'); end if;
 perform pg_advisory_xact_lock(hashtextextended(t.user_id::text,82));
 fp=encode(sha256(convert_to(jsonb_build_array(lower(regexp_replace(e,'\s+',' ','g')),regexp_replace(j,'\s+',' ','g'))::text,'UTF8')),'hex');
 select * into r from public.mcp_receipts where user_id=t.user_id and fingerprint=fp;
 if found then
  return jsonb_build_object('status',case when r.card_id is null then 'previously_deleted' else 'duplicate' end,'card_id',r.card_id);
 end if;
 if (select count(*) from public.mcp_receipts where user_id=t.user_id and created_at>now()-interval '1 day')>=100
 then return jsonb_build_object('status','daily_limit','message','今日の取り込み上限です。明日もう一度お試しください。'); end if;
 insert into public.cards(user_id,english,japanese,context,source,import_source,import_metadata)
 values(t.user_id,e,j,coalesce(p_payload->>'context',''),'manual','chatgpt',jsonb_build_object(
 'target_expression',coalesce(p_payload->>'target_expression',''),'reason',coalesce(p_payload->>'reason','')))
 returning id into c;
 insert into public.mcp_receipts(user_id,fingerprint,card_id) values(t.user_id,fp,c);
 -- A generation queue failure must not discard the selected phrase.
 begin
  generation_state=public.speakrecall_mcp_queue_material(c,t.user_id);
 exception when others then generation_state='unavailable';
 end;
 update public.cards set import_metadata=coalesce(import_metadata,'{}'::jsonb)||jsonb_build_object('initial_generation_status',generation_state) where id=c;
 return jsonb_build_object('status','saved','card_id',c,'generation_status',generation_state,
  'message',case when generation_state='pending' then 'フレーズを保存し、教材をバックグラウンド生成します。' else 'フレーズは保存しました。教材生成は開始できませんでした。利用枠と接続をご確認ください。' end);
end $$;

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
   results=results||jsonb_build_array(jsonb_build_object('index',n,'status',result->>'status','card_id',result->>'card_id','generation_status',result->>'generation_status'));
   n=n+1;
  end loop;
 exception when sqlstate 'P8201' then
  return jsonb_build_object('status',failure_status,'saved',0,'items','[]'::jsonb,'message','会話のフレーズは保存されていません。内容・利用上限を確認し、同じ内容で再試行してください。');
 end;
 return jsonb_build_object('status','completed','saved',saved,'duplicates',duplicates,'items',results);
end $$;
commit;
