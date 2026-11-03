-- Read-only inspection. Run the whole file in Supabase SQL Editor.
-- No user rows, keys or tokens are selected.
select target.table_name, c.relrowsecurity as rls_enabled
from (values ('profiles'),('cards'),('review_history'),('practice_attempts'),
             ('ai_usage'),('ai_jobs'),('ai_requests'),('alpha_config'),('deletion_requests')) target(table_name)
left join pg_namespace n on n.nspname='public'
left join pg_class c on c.relnamespace=n.oid and c.relname=target.table_name and c.relkind='r'
order by target.table_name;

select tablename,policyname,permissive,roles,cmd,qual,with_check
from pg_policies where schemaname='public'
and tablename in ('profiles','cards','review_history','practice_attempts','ai_usage','ai_jobs','ai_requests','alpha_config','deletion_requests')
order by tablename,policyname;

select table_name,grantee,privilege_type from information_schema.table_privileges
where table_schema='public' and grantee in ('PUBLIC','anon','authenticated','service_role')
and table_name in ('profiles','cards','review_history','practice_attempts','ai_usage','ai_jobs','ai_requests','alpha_config','deletion_requests')
order by table_name,grantee,privilege_type;

select p.proname,pg_get_function_identity_arguments(p.oid) as arguments,
 p.prosecdef as security_definer,p.proconfig,
 has_function_privilege('anon',p.oid,'EXECUTE') as anon_execute,
 has_function_privilege('authenticated',p.oid,'EXECUTE') as authenticated_execute,
 has_function_privilege('service_role',p.oid,'EXECUTE') as service_execute
from pg_proc p join pg_namespace n on n.oid=p.pronamespace
where n.nspname='public' and p.proname like 'speakrecall_%'
order by p.proname;

select private_enabled from public.alpha_config where id=true;
select count(*) as allowed_accounts from public.profiles where alpha_access;

-- Inspect the deployed algorithms, not only migration files.
select p.proname,pg_get_functiondef(p.oid) as definition
from pg_proc p join pg_namespace n on n.oid=p.pronamespace
where n.nspname='public' and p.proname in
 ('speakrecall_begin_ai','speakrecall_begin_ai_internal','speakrecall_review','speakrecall_review_internal','speakrecall_attempts','speakrecall_attempts_internal');
