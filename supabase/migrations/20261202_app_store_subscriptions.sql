-- App Storeの自動更新サブスクリプション（Pro 月額・年額）の記録と、profiles.plan の切り替え。
-- 購入の確認とAppleからの通知はサーバー（backend/app/app_store.py）がAppleの署名を確かめてから、この関数に渡す。
-- 管理者がSQLでProにした人（manual_pro）は、購入がなくてもProのまま。購入でProになった人は、期限が切れるとFreeに戻る。
-- 20261201_ai_cost_ledger.sql の後に適用する。何度実行しても同じ結果になる。
begin;

alter table public.profiles add column if not exists manual_pro boolean not null default false;

create table if not exists public.app_store_subscriptions (
 original_transaction_id text primary key check(length(original_transaction_id) between 1 and 64),
 user_id uuid references auth.users(id) on delete set null,
 environment text not null check(environment in ('Production','Sandbox')),
 product_id text not null check(length(product_id) between 1 and 120),
 last_transaction_id text not null check(length(last_transaction_id) between 1 and 64),
 status text not null check(status in ('active','grace','billing_retry','expired','revoked')),
 expires_at timestamptz,
 auto_renew boolean,
 signed_at timestamptz not null,
 updated_at timestamptz not null default now()
);
create index if not exists app_store_subscriptions_user on public.app_store_subscriptions(user_id);
alter table public.app_store_subscriptions enable row level security;
revoke all on public.app_store_subscriptions from public,anon,authenticated;
grant all on public.app_store_subscriptions to service_role;

-- Everyone who is Pro today was made Pro by hand. Only before their first store purchase, so a rerun never changes it.
update public.profiles p set manual_pro=true
 where p.plan='pro' and not p.manual_pro and not exists(select 1 from public.app_store_subscriptions s where s.user_id=p.user_id);

-- Pro while a subscription is active or in Apple's grace period, or when an administrator set it by hand.
create or replace function public.speakrecall_sync_store_plan(p_user uuid)
returns text language plpgsql security definer set search_path='' as $$
declare paid boolean; tier text;
begin
 if p_user is null then return null; end if;
 paid:=exists(select 1 from public.app_store_subscriptions where user_id=p_user and status in ('active','grace') and expires_at>now());
 update public.profiles set plan=case when paid or manual_pro then 'pro' else 'free' end where user_id=p_user returning plan into tier;
 return tier;
end $$;

-- Applies one signed transaction or notification that the server already verified.
-- An older message than the one stored is ignored. A subscription stays with the account that bought it.
create or replace function public.speakrecall_apply_app_store(p_user uuid,p_original text,p_transaction text,p_product text,p_environment text,
 p_status text,p_expires timestamptz,p_auto_renew boolean,p_signed timestamptz)
returns jsonb language plpgsql security definer set search_path='' as $$
declare s public.app_store_subscriptions; owner uuid;
begin
 if p_original is null or p_transaction is null or p_product is null or p_signed is null
  or p_environment not in ('Production','Sandbox') or p_status not in ('active','grace','billing_retry','expired','revoked') then
  return jsonb_build_object('error','invalid_request');
 end if;
 if p_user is not null and not exists(select 1 from public.profiles where user_id=p_user) then return jsonb_build_object('error','unknown_user'); end if;
 select * into s from public.app_store_subscriptions where original_transaction_id=p_original for update;
 if found then
  if s.user_id is not null and p_user is not null and s.user_id<>p_user then
   return jsonb_build_object('error','owned_by_other');
  end if;
  owner:=coalesce(s.user_id,p_user);
  if p_signed>=s.signed_at then
   update public.app_store_subscriptions set user_id=owner,environment=p_environment,product_id=p_product,last_transaction_id=p_transaction,
    status=p_status,expires_at=p_expires,auto_renew=coalesce(p_auto_renew,auto_renew),signed_at=p_signed,updated_at=now()
    where original_transaction_id=p_original;
  elsif s.user_id is null and owner is not null then
   update public.app_store_subscriptions set user_id=owner,updated_at=now() where original_transaction_id=p_original;
  end if;
 else
  owner:=p_user;
  insert into public.app_store_subscriptions(original_transaction_id,user_id,environment,product_id,last_transaction_id,status,expires_at,auto_renew,signed_at)
   values(p_original,owner,p_environment,p_product,p_transaction,p_status,p_expires,p_auto_renew,p_signed);
 end if;
 return jsonb_build_object('user',owner,'plan',public.speakrecall_sync_store_plan(owner),
  'status',(select status from public.app_store_subscriptions where original_transaction_id=p_original));
end $$;

-- Ends Pro for store subscriptions whose period passed without a renewal message. The server runs it regularly.
create or replace function public.speakrecall_expire_store_plans()
returns integer language plpgsql security definer set search_path='' as $$
declare u uuid; n integer:=0;
begin
 for u in select p.user_id from public.profiles p where p.plan='pro' and not p.manual_pro
  and exists(select 1 from public.app_store_subscriptions s where s.user_id=p.user_id)
  and not exists(select 1 from public.app_store_subscriptions s where s.user_id=p.user_id and s.status in ('active','grace') and s.expires_at>now())
 loop
  perform public.speakrecall_sync_store_plan(u);n:=n+1;
 end loop;
 return n;
end $$;

-- What the app shows: the plan and the latest store subscription of this account.
create or replace function public.speakrecall_store_status(p_user uuid)
returns jsonb language sql security definer set search_path='' as $$
 select jsonb_build_object('plan',p.plan,'manual',p.manual_pro,'subscription',
  (select jsonb_build_object('product_id',s.product_id,'status',s.status,'expires_at',s.expires_at,'auto_renew',s.auto_renew,'environment',s.environment)
   from public.app_store_subscriptions s where s.user_id=p.user_id order by s.expires_at desc nulls last limit 1))
 from public.profiles p where p.user_id=p_user
$$;

revoke all on function public.speakrecall_sync_store_plan(uuid),
 public.speakrecall_apply_app_store(uuid,text,text,text,text,text,timestamptz,boolean,timestamptz),
 public.speakrecall_expire_store_plans(),public.speakrecall_store_status(uuid) from public,anon,authenticated;
grant execute on function public.speakrecall_apply_app_store(uuid,text,text,text,text,text,timestamptz,boolean,timestamptz),
 public.speakrecall_expire_store_plans(),public.speakrecall_store_status(uuid) to service_role;
commit;
