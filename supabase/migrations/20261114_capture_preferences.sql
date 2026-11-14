-- One-time opt-in. Only the first-party, authenticated settings UI may change it.
-- Requires ASA-82 and conversation_capture migrations. Existing users default OFF.
begin;
alter table public.profiles add column if not exists conversation_capture_enabled boolean not null default false;
alter table public.profiles add column if not exists conversation_capture_changed_at timestamptz;

create or replace function public.speakrecall_mcp_capture_preferences(p_user uuid)
returns jsonb language sql security definer set search_path='' as $$
 select jsonb_build_object('enabled',coalesce((select conversation_capture_enabled from public.profiles where user_id=p_user),false),
 'mode','conversation_end','max_phrases',3)
$$;

create or replace function public.speakrecall_mcp_set_capture_preferences(p_user uuid,p_enabled boolean)
returns jsonb language plpgsql security definer set search_path='' as $$
begin
 if p_enabled is null then raise exception 'invalid_preference'; end if;
 update public.profiles set conversation_capture_enabled=p_enabled,conversation_capture_changed_at=now() where user_id=p_user;
 if not found then raise exception 'unknown_user'; end if;
 return public.speakrecall_mcp_capture_preferences(p_user);
end $$;

create or replace function public.speakrecall_mcp_save_conversation_authorized(p_token_hash text,p_resource text,p_items jsonb,p_authorization text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare t public.mcp_tokens; automatic boolean;
begin
 if p_authorization is null or p_authorization not in ('explicit_request','saved_preference')
 then return jsonb_build_object('status','invalid_input'); end if;
 select * into t from public.mcp_tokens where token_hash=p_token_hash and resource=p_resource and expires_at>now() for share;
 if not found then return jsonb_build_object('status','unauthorized'); end if;
 if p_authorization='saved_preference' then
  -- Recheck at commit, even if ChatGPT read ON before the user switched OFF.
  -- The shared row lock serializes an in-flight save against a settings update.
  select conversation_capture_enabled into automatic from public.profiles where user_id=t.user_id for share;
  if automatic is distinct from true then
   return jsonb_build_object('status','capture_disabled','saved',0,'items','[]'::jsonb,'message','会話終了時の自動登録はOFFです。');
  end if;
 end if;
 return public.speakrecall_mcp_save_conversation(p_token_hash,p_resource,p_items);
end $$;

revoke execute on function public.speakrecall_mcp_capture_preferences(uuid),public.speakrecall_mcp_set_capture_preferences(uuid,boolean),
public.speakrecall_mcp_save_conversation_authorized(text,text,jsonb,text) from public,anon,authenticated;
grant execute on function public.speakrecall_mcp_capture_preferences(uuid),public.speakrecall_mcp_set_capture_preferences(uuid,boolean),
public.speakrecall_mcp_save_conversation_authorized(text,text,jsonb,text) to service_role;
commit;
