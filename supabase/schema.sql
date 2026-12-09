-- ============================================================================
-- Yan Yan Gaming Shop — Complete Supabase PostgreSQL Schema, RLS & Storage
-- Currency: MMK (Ks) | Payments: KPay (KBZ Pay), WavePay & Custom Channels
-- Supports: Storefront Products, Sequential Orders & Recharges, Wallet Sync,
--           Shop Settings, Storage Receipt Slips & Telegram Bot Approvals
--
-- Copy & paste this entire script into Supabase -> SQL Editor -> Run.
-- It is idempotent (safe to re-run on an existing project).
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. SEQUENCES & SEQUENTIAL CODE GENERATORS (#0001, RC-0001)
-- ----------------------------------------------------------------------------
create sequence if not exists public.order_code_seq start 1 increment 1;
create sequence if not exists public.recharge_code_seq start 1 increment 1;

create or replace function public.next_order_code()
returns text
language sql
volatile
as $$
  select '#' || lpad(nextval('public.order_code_seq')::text, 4, '0');
$$;

create or replace function public.next_recharge_code()
returns text
language sql
volatile
as $$
  select 'RC-' || lpad(nextval('public.recharge_code_seq')::text, 4, '0');
$$;

-- Shared updated_at trigger helper
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ----------------------------------------------------------------------------
-- 2. PRODUCTS TABLE (Game Top-Ups & Digital Subscriptions priced in Ks)
-- ----------------------------------------------------------------------------
create table if not exists public.products (
  id text primary key,
  game_id text not null,
  game_title text not null,
  product_type text not null default 'game_topup'
    check (product_type in ('game_topup', 'digital_subscription')),
  server_region text not null default 'Global',
  name text not null,
  category text not null default 'packs'
    check (category in ('packs', 'small_diamond', 'subscription')),
  price_ks integer not null check (price_ks >= 0),
  currency text not null default 'Ks',
  sub_label text default 'Instant Delivery',
  badge_text text,
  image_url text,
  icon_badge text,
  instant_delivery boolean not null default true,
  enabled boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_products_game_server
  on public.products (game_id, server_region, sort_order);

create index if not exists idx_products_enabled
  on public.products (enabled);

drop trigger if exists trg_products_updated_at on public.products;
create trigger trg_products_updated_at
  before update on public.products
  for each row execute function public.set_updated_at();

-- Initial starter products (priced in Ks)
insert into public.products (
  id, game_id, game_title, product_type, server_region, name, category,
  price_ks, sub_label, badge_text, icon_badge, sort_order
)
values
  ('mlbb-wdp-global', 'mobile-legends', 'Mobile Legends', 'game_topup', 'Global', 'Weekly Diamond Pass', 'packs', 7400, 'Instant Delivery', 'Hot', '💎', 1),
  ('mlbb-86-global', 'mobile-legends', 'Mobile Legends', 'game_topup', 'Global', '86 Diamonds', 'small_diamond', 5800, 'Instant Delivery', null, '💎', 2),
  ('pubg-60uc-global', 'pubg-mobile', 'PUBG Mobile', 'game_topup', 'Global', '60 UC', 'small_diamond', 4300, 'Instant Delivery', null, '🎮', 3),
  ('sub-discord-nitro', 'digital-subscriptions', 'Digital Subscriptions', 'digital_subscription', 'Global', 'Discord Nitro (1 Month)', 'subscription', 18500, 'Official Activation', 'Popular', '⚡', 4)
on conflict (id) do nothing;

-- ----------------------------------------------------------------------------
-- 3. USERS ACTIVITY & WALLET BALANCES (Salted PBKDF2 hash only — no plain passwords)
-- ----------------------------------------------------------------------------
create table if not exists public.users_activity (
  user_id text primary key,
  account_name text not null,
  phone_number text not null unique,
  email text,
  password_hash text not null,
  wallet_balance integer not null default 0 check (wallet_balance >= 0),
  last_login_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create index if not exists idx_users_activity_phone
  on public.users_activity (phone_number);

create index if not exists idx_users_activity_last_login
  on public.users_activity (last_login_at desc);

-- ----------------------------------------------------------------------------
-- 4. ORDERS TABLE (Supports Wallet/KPay/WavePay tracking & Telegram Bot Review)
-- ----------------------------------------------------------------------------
create table if not exists public.orders (
  id text primary key,
  order_code text not null unique default public.next_order_code(),
  user_id text,
  user_name text,
  user_phone text,
  user_email text,
  game_id text not null,
  game_title text not null,
  pack_id text not null,
  pack_name text not null,
  server_region text not null default 'Global',
  game_id_value text not null,
  server_id_value text,
  quantity integer not null default 1 check (quantity > 0),
  unit_amount integer not null default 0 check (unit_amount >= 0),
  total_amount integer not null check (total_amount >= 0),
  payment_method text not null default 'Wallet',
  receipt_url text,
  status text not null default 'စစ်ဆေးဆဲ'
    check (status in ('စစ်ဆေးဆဲ', 'အတည်ပြုပြီး', 'ပယ်ဖျက်ပြီး', 'pending', 'approved', 'rejected')),
  admin_note text,
  telegram_chat_id text,
  telegram_message_id bigint,
  reviewed_by text,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Safe column upgrades for existing projects
alter table public.orders add column if not exists payment_method text not null default 'Wallet';
alter table public.orders add column if not exists receipt_url text;
alter table public.orders add column if not exists telegram_chat_id text;
alter table public.orders add column if not exists telegram_message_id bigint;
alter table public.orders add column if not exists reviewed_by text;
alter table public.orders add column if not exists reviewed_at timestamptz;
alter table public.orders add column if not exists updated_at timestamptz not null default now();

create index if not exists idx_orders_created_at
  on public.orders (created_at desc);

create index if not exists idx_orders_status
  on public.orders (status);

create index if not exists idx_orders_user_id
  on public.orders (user_id);

create index if not exists idx_orders_telegram_msg
  on public.orders (telegram_chat_id, telegram_message_id);

drop trigger if exists trg_orders_updated_at on public.orders;
create trigger trg_orders_updated_at
  before update on public.orders
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 5. RECHARGES TABLE (KPay / WavePay Payment Slips & Wallet Top-Up Requests)
-- ----------------------------------------------------------------------------
create table if not exists public.recharges (
  id text primary key,
  recharge_code text not null unique default public.next_recharge_code(),
  user_id text,
  user_name text,
  user_phone text,
  user_email text,
  payment_method text not null, -- e.g. 'KPay', 'KBZ Pay', 'WavePay', 'WAVEPAY'
  account_number text not null,
  amount integer not null check (amount > 0),
  receipt_url text,
  receipt_name text,
  status text not null default 'စစ်ဆေးဆဲ'
    check (status in ('စစ်ဆေးဆဲ', 'အတည်ပြုပြီး', 'ပယ်ဖျက်ပြီး', 'pending', 'approved', 'rejected')),
  admin_note text,
  telegram_chat_id text,
  telegram_message_id bigint,
  reviewed_by text,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.recharges add column if not exists telegram_chat_id text;
alter table public.recharges add column if not exists telegram_message_id bigint;
alter table public.recharges add column if not exists reviewed_by text;
alter table public.recharges add column if not exists reviewed_at timestamptz;
alter table public.recharges add column if not exists updated_at timestamptz not null default now();

create index if not exists idx_recharges_created_at
  on public.recharges (created_at desc);

create index if not exists idx_recharges_status
  on public.recharges (status);

create index if not exists idx_recharges_user_id
  on public.recharges (user_id);

create index if not exists idx_recharges_telegram_msg
  on public.recharges (telegram_chat_id, telegram_message_id);

drop trigger if exists trg_recharges_updated_at on public.recharges;
create trigger trg_recharges_updated_at
  before update on public.recharges
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 6. SHOP SETTINGS TABLE (Singleton row id = 'default')
--    Note: Store Telegram Bot Token ONLY in Edge Function/Server env secrets!
-- ----------------------------------------------------------------------------
create table if not exists public.shop_settings (
  id text primary key default 'default',
  shop_name text not null default 'Yan Yan Gaming Shop',
  shop_tagline text not null default 'Game Top-Up Store',
  shop_bio text not null default 'Instant Delivery · 24/7 MMK Top-Up',
  logo_url text,
  bg_theme text not null default '#fdf8ee',
  admin_pin_hash text,
  support_contact jsonb not null default '{}'::jsonb,
  telegram_admin_chat_id text,
  custom_items jsonb not null default '[]'::jsonb,
  payment_methods jsonb not null default '[]'::jsonb,
  promotions jsonb not null default '[]'::jsonb,
  giveaways jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.shop_settings
  add column if not exists support_contact jsonb not null default '{}'::jsonb;

alter table public.shop_settings
  add column if not exists telegram_admin_chat_id text;

insert into public.shop_settings (id)
values ('default')
on conflict (id) do nothing;

drop trigger if exists trg_shop_settings_updated_at on public.shop_settings;
create trigger trg_shop_settings_updated_at
  before update on public.shop_settings
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 7. ATOMIC WALLET, ORDER, RECHARGE & TELEGRAM BOT APPROVAL FUNCTIONS
-- ----------------------------------------------------------------------------

-- Place an order and deduct wallet balance atomically (always starts pending)
create or replace function public.place_order_atomic(
  p_id text,
  p_user_id text,
  p_user_name text,
  p_user_phone text,
  p_user_email text,
  p_game_id text,
  p_game_title text,
  p_pack_id text,
  p_pack_name text,
  p_server_region text,
  p_game_id_value text,
  p_server_id_value text,
  p_quantity integer,
  p_unit_amount integer,
  p_total_amount integer
)
returns public.orders
language plpgsql
security definer
set search_path = public
as $$
declare
  v_updated_balance integer;
  v_order public.orders;
begin
  if p_total_amount < 0 or p_quantity <= 0 then
    raise exception 'Invalid order quantity or amount';
  end if;

  if p_user_id is not null and length(trim(p_user_id)) > 0 then
    update public.users_activity
    set wallet_balance = wallet_balance - p_total_amount
    where user_id = p_user_id
      and wallet_balance >= p_total_amount
    returning wallet_balance into v_updated_balance;

    if not found then
      raise exception 'Insufficient wallet balance or user record not found';
    end if;
  end if;

  insert into public.orders (
    id, user_id, user_name, user_phone, user_email,
    game_id, game_title, pack_id, pack_name, server_region,
    game_id_value, server_id_value, quantity, unit_amount, total_amount, status
  )
  values (
    p_id, p_user_id, p_user_name, p_user_phone, p_user_email,
    p_game_id, p_game_title, p_pack_id, p_pack_name, p_server_region,
    p_game_id_value, p_server_id_value, p_quantity, p_unit_amount, p_total_amount, 'စစ်ဆေးဆဲ'
  )
  returning * into v_order;

  return v_order;
end;
$$;

-- Approve a pending recharge once and credit user wallet balance atomically
create or replace function public.admin_approve_recharge_atomic(p_recharge_id text)
returns public.recharges
language plpgsql
security definer
set search_path = public
as $$
declare
  v_recharge public.recharges;
begin
  update public.recharges
  set status = 'အတည်ပြုပြီး',
      reviewed_by = coalesce(reviewed_by, 'admin_panel'),
      reviewed_at = now()
  where (id = p_recharge_id or recharge_code = p_recharge_id)
    and status in ('စစ်ဆေးဆဲ', 'pending')
  returning * into v_recharge;

  if not found then
    return null;
  end if;

  if v_recharge.user_id is not null and length(trim(v_recharge.user_id)) > 0 then
    update public.users_activity
    set wallet_balance = wallet_balance + v_recharge.amount
    where user_id = v_recharge.user_id;
  end if;

  return v_recharge;
end;
$$;

-- Reject a pending order once, save admin note, and refund wallet atomically
create or replace function public.admin_reject_order_atomic(
  p_order_id text,
  p_admin_note text
)
returns public.orders
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order public.orders;
begin
  update public.orders
  set status = 'ပယ်ဖျက်ပြီး',
      admin_note = coalesce(nullif(trim(p_admin_note), ''), 'Order ပယ်ဖျက်ပြီး Wallet ထဲသို့ ငွေပြန်အမ်းပြီးပါပြီ။'),
      reviewed_by = coalesce(reviewed_by, 'admin_panel'),
      reviewed_at = now()
  where (id = p_order_id or order_code = p_order_id)
    and status in ('စစ်ဆေးဆဲ', 'pending')
  returning * into v_order;

  if not found then
    return null;
  end if;

  if v_order.user_id is not null and length(trim(v_order.user_id)) > 0 then
    update public.users_activity
    set wallet_balance = wallet_balance + v_order.total_amount
    where user_id = v_order.user_id;
  end if;

  return v_order;
end;
$$;

-- Telegram Bot Helper: Approve Order by id or order_code ('#0001')
create or replace function public.telegram_approve_order(
  p_order_identifier text,
  p_reviewer text default 'telegram_bot',
  p_admin_note text default null
)
returns public.orders
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order public.orders;
begin
  update public.orders
  set status = 'အတည်ပြုပြီး',
      admin_note = coalesce(nullif(trim(p_admin_note), ''), admin_note),
      reviewed_by = coalesce(nullif(trim(p_reviewer), ''), 'telegram_bot'),
      reviewed_at = now()
  where (id = p_order_identifier or order_code = p_order_identifier)
    and status in ('စစ်ဆေးဆဲ', 'pending')
  returning * into v_order;

  return v_order;
end;
$$;

-- Telegram Bot Helper: Reject & Refund Order by id or order_code ('#0001')
create or replace function public.telegram_reject_order(
  p_order_identifier text,
  p_admin_note text default null,
  p_reviewer text default 'telegram_bot'
)
returns public.orders
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order public.orders;
begin
  update public.orders
  set status = 'ပယ်ဖျက်ပြီး',
      admin_note = coalesce(nullif(trim(p_admin_note), ''), 'Order ပယ်ဖျက်ပြီး Wallet ထဲသို့ ငွေပြန်အမ်းပြီးပါပြီ။'),
      reviewed_by = coalesce(nullif(trim(p_reviewer), ''), 'telegram_bot'),
      reviewed_at = now()
  where (id = p_order_identifier or order_code = p_order_identifier)
    and status in ('စစ်ဆေးဆဲ', 'pending')
  returning * into v_order;

  if not found then
    return null;
  end if;

  if v_order.user_id is not null and length(trim(v_order.user_id)) > 0 then
    update public.users_activity
    set wallet_balance = wallet_balance + v_order.total_amount
    where user_id = v_order.user_id;
  end if;

  return v_order;
end;
$$;

-- Telegram Bot Helper: Approve Recharge by id or recharge_code ('RC-0001')
create or replace function public.telegram_approve_recharge(
  p_recharge_identifier text,
  p_reviewer text default 'telegram_bot'
)
returns public.recharges
language plpgsql
security definer
set search_path = public
as $$
declare
  v_recharge public.recharges;
begin
  update public.recharges
  set status = 'အတည်ပြုပြီး',
      reviewed_by = coalesce(nullif(trim(p_reviewer), ''), 'telegram_bot'),
      reviewed_at = now()
  where (id = p_recharge_identifier or recharge_code = p_recharge_identifier)
    and status in ('စစ်ဆေးဆဲ', 'pending')
  returning * into v_recharge;

  if not found then
    return null;
  end if;

  if v_recharge.user_id is not null and length(trim(v_recharge.user_id)) > 0 then
    update public.users_activity
    set wallet_balance = wallet_balance + v_recharge.amount
    where user_id = v_recharge.user_id;
  end if;

  return v_recharge;
end;
$$;

-- Telegram Bot Helper: Reject Recharge by id or recharge_code ('RC-0001')
create or replace function public.telegram_reject_recharge(
  p_recharge_identifier text,
  p_admin_note text default null,
  p_reviewer text default 'telegram_bot'
)
returns public.recharges
language plpgsql
security definer
set search_path = public
as $$
declare
  v_recharge public.recharges;
begin
  update public.recharges
  set status = 'ပယ်ဖျက်ပြီး',
      admin_note = coalesce(nullif(trim(p_admin_note), ''), 'ငွေဖြည့်သွင်းမှု အချက်အလက် မကိုက်ညီပါသဖြင့် ပယ်ဖျက်ထားပါသည်။'),
      reviewed_by = coalesce(nullif(trim(p_reviewer), ''), 'telegram_bot'),
      reviewed_at = now()
  where (id = p_recharge_identifier or recharge_code = p_recharge_identifier)
    and status in ('စစ်ဆေးဆဲ', 'pending')
  returning * into v_recharge;

  return v_recharge;
end;
$$;

-- ----------------------------------------------------------------------------
-- 8. ROW LEVEL SECURITY (RLS) POLICIES
--    Initial anon-key-compatible policies for direct frontend access.
--    Telegram bots using SUPABASE_SERVICE_ROLE_KEY bypass RLS automatically.
-- ----------------------------------------------------------------------------

alter table public.products enable row level security;
alter table public.users_activity enable row level security;
alter table public.orders enable row level security;
alter table public.recharges enable row level security;
alter table public.shop_settings enable row level security;

-- PRODUCTS: Public read + anon/authenticated admin writes
drop policy if exists "Public read products" on public.products;
create policy "Public read products"
  on public.products for select to anon, authenticated using (true);

drop policy if exists "Anon insert products" on public.products;
create policy "Anon insert products"
  on public.products for insert to anon, authenticated with check (true);

drop policy if exists "Anon update products" on public.products;
create policy "Anon update products"
  on public.products for update to anon, authenticated using (true) with check (true);

drop policy if exists "Anon delete products" on public.products;
create policy "Anon delete products"
  on public.products for delete to anon, authenticated using (true);

-- USERS ACTIVITY
drop policy if exists "Allow anon read users_activity" on public.users_activity;
create policy "Allow anon read users_activity"
  on public.users_activity for select to anon, authenticated using (true);

drop policy if exists "Allow anon insert users_activity" on public.users_activity;
create policy "Allow anon insert users_activity"
  on public.users_activity for insert to anon, authenticated with check (true);

drop policy if exists "Allow anon update users_activity" on public.users_activity;
create policy "Allow anon update users_activity"
  on public.users_activity for update to anon, authenticated using (true) with check (true);

-- ORDERS
drop policy if exists "Allow anon read orders" on public.orders;
create policy "Allow anon read orders"
  on public.orders for select to anon, authenticated using (true);

drop policy if exists "Allow anon insert orders" on public.orders;
create policy "Allow anon insert orders"
  on public.orders for insert to anon, authenticated with check (true);

drop policy if exists "Allow anon update orders" on public.orders;
create policy "Allow anon update orders"
  on public.orders for update to anon, authenticated using (true) with check (true);

-- RECHARGES
drop policy if exists "Allow anon read recharges" on public.recharges;
create policy "Allow anon read recharges"
  on public.recharges for select to anon, authenticated using (true);

drop policy if exists "Allow anon insert recharges" on public.recharges;
create policy "Allow anon insert recharges"
  on public.recharges for insert to anon, authenticated with check (true);

drop policy if exists "Allow anon update recharges" on public.recharges;
create policy "Allow anon update recharges"
  on public.recharges for update to anon, authenticated using (true) with check (true);

-- SHOP SETTINGS
drop policy if exists "Allow anon read shop_settings" on public.shop_settings;
create policy "Allow anon read shop_settings"
  on public.shop_settings for select to anon, authenticated using (true);

drop policy if exists "Allow anon upsert shop_settings" on public.shop_settings;
create policy "Allow anon upsert shop_settings"
  on public.shop_settings for insert to anon, authenticated with check (true);

drop policy if exists "Allow anon update shop_settings" on public.shop_settings;
create policy "Allow anon update shop_settings"
  on public.shop_settings for update to anon, authenticated using (true) with check (true);

-- ----------------------------------------------------------------------------
-- 9. SUPABASE STORAGE BUCKET ('receipts') & POLICIES
--    Allows customers to upload KPay / WavePay payment slip images and view them.
-- ----------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'receipts',
  'receipts',
  true,
  5242880, -- 5 MB max per upload
  array['image/jpeg', 'image/png', 'image/webp', 'image/gif']
)
on conflict (id) do update
  set public = true,
      file_size_limit = 5242880,
      allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'image/gif'];

drop policy if exists "Public read receipts bucket" on storage.objects;
create policy "Public read receipts bucket"
  on storage.objects for select to public
  using (bucket_id = 'receipts');

drop policy if exists "Anon upload receipts bucket" on storage.objects;
create policy "Anon upload receipts bucket"
  on storage.objects for insert to anon, authenticated
  with check (bucket_id = 'receipts');

drop policy if exists "Anon update receipts bucket" on storage.objects;
create policy "Anon update receipts bucket"
  on storage.objects for update to anon, authenticated
  using (bucket_id = 'receipts') with check (bucket_id = 'receipts');
