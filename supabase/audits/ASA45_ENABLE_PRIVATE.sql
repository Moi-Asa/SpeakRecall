-- Activation only. No existing cards/history are deleted.
-- Replace OWNER_UUID with your own existing Authentication > Users UUID.
-- Run AFTER ASA45_READ_ONLY.sql and after confirming the ASA-16 migration exists.
begin;
do $$declare owner_id uuid:='OWNER_UUID'::uuid;begin
 update public.profiles set alpha_access=true where user_id=owner_id;
 if not found then raise exception 'Owner profile does not exist'; end if;
 if (select count(*) from public.profiles where alpha_access) not between 1 and 6 then
  raise exception 'Add the owner/invited profiles first (maximum owner + five testers)';
 end if;
end $$;
update public.alpha_config set private_enabled=true where id=true;
commit;
