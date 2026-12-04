-- FastPickup Express - Supabase PostgreSQL Schema
-- Run this SQL script once in your Supabase SQL Editor

create table if not exists public.companies (
  id text primary key,
  name text not null,
  username text not null unique,
  password text not null,
  phone text not null default '',
  tracking_prefix text not null default 'SHP-',
  next_sequence integer not null default 10001,
  is_active boolean not null default true,
  created_at text not null
);

create table if not exists public.app_users (
  id text primary key,
  full_name text not null,
  username text not null unique,
  password text not null,
  phone text not null default '',
  role text not null default 'dispatcher',
  zone text default '',
  is_active boolean not null default true,
  created_at text not null
);

create table if not exists public.couriers (
  id text primary key,
  name text not null,
  code text not null,
  username text not null,
  password text not null,
  phone text not null default '',
  email text,
  avatar text not null default '',
  vehicle_type text not null default 'motorcycle',
  vehicle_plate text not null default '',
  zone text not null default '',
  status text not null default 'active',
  current_location_name text not null default '',
  lat double precision,
  lng double precision,
  active_tasks_count integer not null default 0,
  completed_today_count integer not null default 0,
  battery_level integer,
  rating double precision
);

create table if not exists public.merchants (
  id text primary key,
  name text not null,
  store_name text not null,
  code text not null,
  phone text not null default '',
  alt_phone text,
  city text not null default 'القاهرة',
  zone text not null default '',
  address text not null default '',
  landmark text,
  lat double precision,
  lng double precision,
  category text not null default 'عام',
  notes text,
  total_pickups_completed integer not null default 0
);

create table if not exists public.pickups (
  id text primary key,
  code text not null,
  merchant_id text not null,
  merchant_data jsonb not null,
  courier_id text,
  courier_data jsonb,
  created_at text not null,
  scheduled_time text not null,
  priority text not null default 'normal',
  expected_parcels_count integer not null default 1,
  actual_parcels_count integer not null default 0,
  status text not null default 'pending',
  cancellation_reason text,
  scanned_barcodes jsonb not null default '[]'::jsonb,
  notes text,
  merchant_signature text,
  proof_photo_url text,
  receipt_number text,
  completed_at text,
  delivered_to_hub_at text,
  history jsonb not null default '[]'::jsonb
);

create table if not exists public.shipments (
  id text primary key,
  tracking_number text not null unique,
  company_id text,
  company_name text,
  sender_name text not null default '',
  sender_phone text not null default '',
  recipient_name text not null,
  recipient_phone text not null,
  recipient_address text not null,
  zone text not null default '',
  city text not null default 'القاهرة',
  cod_amount numeric not null default 0,
  shipping_fee numeric not null default 0,
  weight_kg numeric not null default 1,
  pieces_count integer not null default 1,
  product_description text not null default '',
  status text not null default 'pending_pickup',
  courier_id text,
  courier_name text,
  pickup_id text,
  warehouse_bin text,
  notes text,
  created_at text not null,
  updated_at text not null
);

create table if not exists public.attendance_records (
  id text primary key,
  person_id text not null,
  person_name text not null,
  person_role text not null default 'courier',
  date text not null,
  check_in_time text,
  check_out_time text,
  status text not null default 'present',
  zone text default '',
  notes text default ''
);

create table if not exists public.activity_logs (
  id text primary key,
  timestamp text not null,
  type text not null,
  courier_name text,
  merchant_name text not null,
  task_code text not null,
  title text not null,
  details text not null
);

-- Enable open access policies for direct client usage with anon key
alter table public.companies enable row level security;
alter table public.app_users enable row level security;
alter table public.couriers enable row level security;
alter table public.merchants enable row level security;
alter table public.pickups enable row level security;
alter table public.shipments enable row level security;
alter table public.attendance_records enable row level security;
alter table public.activity_logs enable row level security;

create policy "Allow all operations on companies" on public.companies for all using (true) with check (true);
create policy "Allow all operations on app_users" on public.app_users for all using (true) with check (true);
create policy "Allow all operations on couriers" on public.couriers for all using (true) with check (true);
create policy "Allow all operations on merchants" on public.merchants for all using (true) with check (true);
create policy "Allow all operations on pickups" on public.pickups for all using (true) with check (true);
create policy "Allow all operations on shipments" on public.shipments for all using (true) with check (true);
create policy "Allow all operations on attendance_records" on public.attendance_records for all using (true) with check (true);
create policy "Allow all operations on activity_logs" on public.activity_logs for all using (true) with check (true);
