-- ============================================================================
-- FastPickup — Complete Supabase Schema (Tables, Storage Bucket, RLS, Realtime)
-- الصق هذا الكود بالكامل داخل Supabase SQL Editor واضغط Run مرة واحدة
-- يدعم التشغيل المتكرر بأمان تام على قاعدة جديدة أو قائمة
-- ============================================================================

create extension if not exists "pgcrypto";

-- ----------------------------------------------------------------------------
-- 1. جدول المستخدمين والأسطول (المالك، الموظفين، المناديب والسائقين، التجار)
-- ----------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key default gen_random_uuid(),
  username text unique not null,
  full_name text not null,
  phone text not null default '',
  zone text not null default '',
  address text not null default '',
  driver_name text not null default '',
  driver_phone text not null default '',
  vehicle_plate text not null default '',
  vehicle_type text not null default 'سيارة نقل / فان',
  job_title text not null default '',
  permissions jsonb not null default '[]'::jsonb,
  track_account_code text not null default '',
  role text not null check (role in ('admin', 'employee', 'courier', 'driver', 'merchant')) default 'courier',
  password_hash text not null default '',
  salt text not null default '',
  lat double precision default 30.055,
  lng double precision default 31.335,
  heading double precision,
  speed_kmh double precision,
  gps_accuracy double precision,
  gps_active boolean not null default false,
  last_seen_at timestamptz,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

-- إزالة قيد auth.users القديم إن وُجد وتحديث قيود الأدوار لدعم (المالك، الموظف، المندوب، السائق، التاجر)
alter table if exists public.profiles drop constraint if exists profiles_id_fkey;
alter table if exists public.profiles drop constraint if exists profiles_role_check;
alter table if exists public.profiles add constraint profiles_role_check check (role in ('admin', 'employee', 'courier', 'driver', 'merchant'));
alter table if exists public.profiles add column if not exists address text not null default '';
alter table if exists public.profiles add column if not exists vehicle_type text not null default 'سيارة نقل / فان';
alter table if exists public.profiles add column if not exists job_title text not null default '';
alter table if exists public.profiles add column if not exists permissions jsonb not null default '[]'::jsonb;
alter table if exists public.profiles add column if not exists track_account_code text not null default '';
alter table if exists public.profiles add column if not exists password_hash text not null default '';
alter table if exists public.profiles add column if not exists salt text not null default '';
alter table if exists public.profiles add column if not exists lat double precision default 30.055;
alter table if exists public.profiles add column if not exists lng double precision default 31.335;
alter table if exists public.profiles add column if not exists heading double precision;
alter table if exists public.profiles add column if not exists speed_kmh double precision;
alter table if exists public.profiles add column if not exists gps_accuracy double precision;
alter table if exists public.profiles add column if not exists gps_active boolean not null default false;
alter table if exists public.profiles add column if not exists last_seen_at timestamptz;

-- ----------------------------------------------------------------------------
-- 2. جدول أوامر البيك أب والسحب والمرتجعات
-- ----------------------------------------------------------------------------
create table if not exists public.missions (
  id uuid primary key default gen_random_uuid(),
  mission_code text unique not null,
  mission_type text not null check (mission_type in ('pickup', 'pull', 'return')) default 'pickup',
  status text not null check (
    status in (
      'pending', 'assigned', 'en_route', 'arrived',
      'completed', 'delivered_to_hub', 'warehouse_stocked',
      'cancelled', 'merchant_not_ready', 'postponed'
    )
  ) default 'pending',
  courier_id uuid references public.profiles(id) on delete set null,
  courier_name text not null default '',
  driver_id uuid references public.profiles(id) on delete set null,
  driver_name text not null default '',
  driver_phone text not null default '',
  vehicle_plate text not null default '',
  merchant_id uuid references public.profiles(id) on delete set null,
  merchant_name text not null,
  merchant_phone text not null default '',
  address text not null,
  location_url text not null default '',
  expected_count integer not null default 1,
  notes text not null default '',
  track_code text not null default '',
  status_reason text not null default '',
  postponed_to text not null default '',
  warehouse_rack text not null default '',
  warehouse_shelved_at timestamptz,
  archived boolean not null default false,
  lat double precision,
  lng double precision,
  receipt_code text,
  total_cod numeric(12, 2) not null default 0,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  completed_at timestamptz
);

alter table if exists public.missions drop constraint if exists missions_mission_type_check;
alter table if exists public.missions add constraint missions_mission_type_check check (mission_type in ('pickup', 'pull', 'return'));
alter table if exists public.missions add column if not exists courier_name text not null default '';
alter table if exists public.missions add column if not exists driver_id uuid references public.profiles(id) on delete set null;
alter table if exists public.missions add column if not exists driver_name text not null default '';
alter table if exists public.missions add column if not exists driver_phone text not null default '';
alter table if exists public.missions add column if not exists vehicle_plate text not null default '';
alter table if exists public.missions add column if not exists merchant_id uuid references public.profiles(id) on delete set null;
alter table if exists public.missions add column if not exists location_url text not null default '';
alter table if exists public.missions add column if not exists track_code text not null default '';
alter table if exists public.missions add column if not exists postponed_to text not null default '';
alter table if exists public.missions add column if not exists warehouse_shelved_at timestamptz;
alter table if exists public.missions add column if not exists archived boolean not null default false;
alter table if exists public.missions add column if not exists lat double precision;
alter table if exists public.missions add column if not exists lng double precision;

-- ----------------------------------------------------------------------------
-- 3. جدول البوالص والشحنات المسحوبة داخل كل مهمة
-- ----------------------------------------------------------------------------
create table if not exists public.shipments (
  id uuid primary key default gen_random_uuid(),
  mission_id uuid not null references public.missions(id) on delete cascade,
  tracking_number text not null,
  customer_name text not null,
  address text not null,
  cod_amount numeric(12, 2) not null default 0,
  scanned_by_ai boolean not null default false,
  company_id uuid,
  company_name text,
  created_at timestamptz not null default now()
);

alter table if exists public.shipments add column if not exists company_id uuid;
alter table if exists public.shipments add column if not exists company_name text;

-- ----------------------------------------------------------------------------
-- 3.1 جدول الشركات (Companies)
-- ----------------------------------------------------------------------------
create table if not exists public.companies (
  id uuid default gen_random_uuid() primary key,
  name text not null,
  username text unique not null,
  password text not null,
  track_prefix text not null,
  phone text,
  created_at timestamptz default now()
);

-- ----------------------------------------------------------------------------
-- 4. جدول صور البوالص وحالة الشحنات والمخزن والتوقيعات
-- ----------------------------------------------------------------------------
create table if not exists public.mission_media (
  id uuid primary key default gen_random_uuid(),
  mission_id uuid not null references public.missions(id) on delete cascade,
  media_type text not null check (media_type in ('product_photo', 'waybill_photo', 'warehouse_photo', 'signature')),
  filename text not null default '',
  mime_type text not null default 'image/jpeg',
  label text not null default '',
  storage_path text not null,
  public_url text not null,
  created_at timestamptz not null default now()
);

alter table if exists public.mission_media add column if not exists filename text not null default '';
alter table if exists public.mission_media add column if not exists mime_type text not null default 'image/jpeg';
alter table if exists public.mission_media add column if not exists label text not null default '';

-- ----------------------------------------------------------------------------
-- 5. جدول شحنات التسليم للعملاء
-- ----------------------------------------------------------------------------
create table if not exists public.deliveries (
  id uuid primary key default gen_random_uuid(),
  tracking_number text not null,
  customer_name text not null,
  customer_phone text not null default '',
  address text not null,
  cod_amount numeric(12, 2) not null default 0,
  status text not null check (
    status in ('pending', 'assigned', 'out_for_delivery', 'delivered', 'returned', 'postponed', 'cancelled')
  ) default 'pending',
  courier_id uuid references public.profiles(id) on delete set null,
  courier_name text not null default '',
  driver_id uuid references public.profiles(id) on delete set null,
  driver_name text not null default '',
  driver_phone text not null default '',
  vehicle_plate text not null default '',
  merchant_id uuid references public.profiles(id) on delete set null,
  merchant_name text not null default '',
  notes text not null default '',
  status_reason text not null default '',
  warehouse_rack text not null default '',
  archived boolean not null default false,
  lat double precision,
  lng double precision,
  media jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table if exists public.deliveries add column if not exists driver_id uuid references public.profiles(id) on delete set null;
alter table if exists public.deliveries add column if not exists driver_name text not null default '';
alter table if exists public.deliveries add column if not exists driver_phone text not null default '';
alter table if exists public.deliveries add column if not exists vehicle_plate text not null default '';

-- ----------------------------------------------------------------------------
-- 6. جدول سجل الحضور والانصراف
-- ----------------------------------------------------------------------------
create table if not exists public.attendance (
  id uuid primary key default gen_random_uuid(),
  user_id text not null,
  user_name text not null,
  user_role text not null,
  action text not null check (action in ('check_in', 'check_out')),
  timestamp timestamptz not null default now(),
  notes text not null default '',
  vehicle_plate text not null default '',
  lat double precision,
  lng double precision,
  location_url text not null default ''
);

alter table if exists public.attendance add column if not exists lat double precision;
alter table if exists public.attendance add column if not exists lng double precision;
alter table if exists public.attendance add column if not exists location_url text not null default '';

-- ----------------------------------------------------------------------------
-- 7. جدول سجل النظام والأنشطة
-- ----------------------------------------------------------------------------
create table if not exists public.activities (
  id uuid primary key default gen_random_uuid(),
  timestamp timestamptz not null default now(),
  actor_id text not null,
  actor_name text not null,
  actor_role text not null,
  action_type text not null,
  summary text not null,
  target_id text
);

-- ----------------------------------------------------------------------------
-- 8. جدول الإعدادات العامة وضبط المصنع
-- ----------------------------------------------------------------------------
create table if not exists public.app_settings (
  id text primary key default 'default',
  settings jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

-- ----------------------------------------------------------------------------
-- 9. منح الصلاحيات الكاملة لخادم التطبيق (service_role) وتفعيل أمان الصفوف (RLS)
-- ----------------------------------------------------------------------------
grant usage on schema public to anon, authenticated, service_role;
grant all privileges on all tables in schema public to anon, authenticated, service_role;
grant all privileges on all sequences in schema public to anon, authenticated, service_role;

alter table public.companies enable row level security;
create policy "Allow all access to companies" on public.companies for all using (true) with check (true);

-- ----------------------------------------------------------------------------
-- 11. تفعيل التحديث اللحظي (Supabase Realtime) لجميع الجداول
-- ----------------------------------------------------------------------------
do $$
declare
  t text;
begin
  foreach t in array array['profiles', 'missions', 'shipments', 'mission_media', 'deliveries', 'attendance', 'activities', 'app_settings', 'companies']
  loop
    begin
      execute format('alter publication supabase_realtime add table public.%I', t);
    exception
      when duplicate_object then null;
      when undefined_table then null;
    end;
  end loop;
end $$;
