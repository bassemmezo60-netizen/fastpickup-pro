-- FastPickup Database Schema for Supabase

CREATE TABLE IF NOT EXISTS public.companies (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  name text NOT NULL,
  username text UNIQUE NOT NULL,
  password text NOT NULL,
  track_prefix text NOT NULL,
  phone text,
  created_at timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.shipments (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  tracking_number text UNIQUE NOT NULL,
  sender_name text,
  recipient_name text,
  recipient_phone text,
  destination text,
  status text DEFAULT 'Pending',
  cod_amount numeric DEFAULT 0,
  created_at timestamptz DEFAULT now(),
  company_id uuid REFERENCES public.companies(id) ON DELETE SET NULL,
  company_name text
);

ALTER TABLE public.shipments ADD COLUMN IF NOT EXISTS company_id uuid;
ALTER TABLE public.shipments ADD COLUMN IF NOT EXISTS company_name text;

CREATE TABLE IF NOT EXISTS public.attendance (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id text,
  user_name text,
  role text,
  action text, -- 'check_in' or 'check_out'
  timestamp timestamptz DEFAULT now()
);

GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO anon, authenticated, service_role;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO anon, authenticated, service_role;
