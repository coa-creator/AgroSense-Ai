
-- Create role enum
CREATE TYPE public.app_role AS ENUM ('admin', 'user');

-- Cities table
CREATE TABLE public.cities (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text UNIQUE NOT NULL
);
ALTER TABLE public.cities ENABLE ROW LEVEL SECURITY;

-- User roles table (separate from profiles per security best practice)
CREATE TABLE public.user_roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  role app_role NOT NULL DEFAULT 'user',
  UNIQUE(user_id, role)
);
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;

-- Profiles table
CREATE TABLE public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  username text UNIQUE NOT NULL,
  full_name text,
  city_id uuid REFERENCES public.cities(id),
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

-- Parcels table
CREATE TABLE public.parcels (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  name text NOT NULL,
  area_ha numeric(10,2) NOT NULL DEFAULT 1,
  culture_type text,
  lat numeric(9,6) NOT NULL,
  lon numeric(9,6) NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.parcels ENABLE ROW LEVEL SECURITY;

-- Weather daily table
CREATE TABLE public.weather_daily (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  parcel_id uuid REFERENCES public.parcels(id) ON DELETE CASCADE NOT NULL,
  date date NOT NULL,
  precip_mm numeric(10,2) NOT NULL DEFAULT 0,
  temp_min numeric(10,2),
  temp_max numeric(10,2),
  UNIQUE(parcel_id, date)
);
ALTER TABLE public.weather_daily ENABLE ROW LEVEL SECURITY;

-- Recommendations table
CREATE TABLE public.recommendations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  parcel_id uuid REFERENCES public.parcels(id) ON DELETE CASCADE NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  source text NOT NULL CHECK (source IN ('ai', 'rules')),
  summary text NOT NULL,
  details text,
  risk_level text NOT NULL DEFAULT 'green' CHECK (risk_level IN ('green', 'yellow', 'red')),
  inputs jsonb
);
ALTER TABLE public.recommendations ENABLE ROW LEVEL SECURITY;
CREATE INDEX idx_recommendations_parcel_created ON public.recommendations(parcel_id, created_at DESC);

-- Admin notes table
CREATE TABLE public.admin_notes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  parcel_id uuid REFERENCES public.parcels(id) ON DELETE SET NULL,
  note text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.admin_notes ENABLE ROW LEVEL SECURITY;

-- ============ HELPER FUNCTIONS ============

-- Check if user has a specific role
CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role app_role)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = _user_id AND role = _role
  )
$$;

-- Check if current user is admin
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.has_role(auth.uid(), 'admin')
$$;

-- Check if current user owns a parcel
CREATE OR REPLACE FUNCTION public.user_owns_parcel(_parcel_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.parcels
    WHERE id = _parcel_id AND user_id = auth.uid()
  )
$$;

-- Auto-create profile on signup trigger
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, username, full_name)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data->>'username', split_part(NEW.email, '@', 1)),
    COALESCE(NEW.raw_user_meta_data->>'full_name', '')
  );
  INSERT INTO public.user_roles (user_id, role)
  VALUES (NEW.id, COALESCE((NEW.raw_user_meta_data->>'role')::app_role, 'user'));
  RETURN NEW;
END;
$$;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- ============ RLS POLICIES ============

-- Cities: everyone can read, admin can manage
CREATE POLICY "Anyone can read cities" ON public.cities FOR SELECT USING (true);
CREATE POLICY "Admins manage cities" ON public.cities FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

-- User roles: users see own, admin sees all
CREATE POLICY "Users read own roles" ON public.user_roles FOR SELECT TO authenticated USING (user_id = auth.uid() OR public.is_admin());
CREATE POLICY "Admins manage roles" ON public.user_roles FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

-- Profiles
CREATE POLICY "Users read own profile or admin" ON public.profiles FOR SELECT TO authenticated USING (id = auth.uid() OR public.is_admin());
CREATE POLICY "Users insert own profile" ON public.profiles FOR INSERT TO authenticated WITH CHECK (id = auth.uid());
CREATE POLICY "Users update own profile or admin" ON public.profiles FOR UPDATE TO authenticated USING (id = auth.uid() OR public.is_admin());
CREATE POLICY "Admins delete profiles" ON public.profiles FOR DELETE TO authenticated USING (public.is_admin());

-- Parcels
CREATE POLICY "Users read own parcels or admin" ON public.parcels FOR SELECT TO authenticated USING (user_id = auth.uid() OR public.is_admin());
CREATE POLICY "Users insert own parcels" ON public.parcels FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid() OR public.is_admin());
CREATE POLICY "Users update own parcels or admin" ON public.parcels FOR UPDATE TO authenticated USING (user_id = auth.uid() OR public.is_admin());
CREATE POLICY "Users delete own parcels or admin" ON public.parcels FOR DELETE TO authenticated USING (user_id = auth.uid() OR public.is_admin());

-- Weather daily
CREATE POLICY "Users read own weather or admin" ON public.weather_daily FOR SELECT TO authenticated USING (public.user_owns_parcel(parcel_id) OR public.is_admin());
CREATE POLICY "Users insert own weather or admin" ON public.weather_daily FOR INSERT TO authenticated WITH CHECK (public.user_owns_parcel(parcel_id) OR public.is_admin());
CREATE POLICY "Users update own weather or admin" ON public.weather_daily FOR UPDATE TO authenticated USING (public.user_owns_parcel(parcel_id) OR public.is_admin());
CREATE POLICY "Users delete own weather or admin" ON public.weather_daily FOR DELETE TO authenticated USING (public.user_owns_parcel(parcel_id) OR public.is_admin());

-- Recommendations
CREATE POLICY "Users read own recs or admin" ON public.recommendations FOR SELECT TO authenticated USING (public.user_owns_parcel(parcel_id) OR public.is_admin());
CREATE POLICY "Users insert own recs or admin" ON public.recommendations FOR INSERT TO authenticated WITH CHECK (public.user_owns_parcel(parcel_id) OR public.is_admin());
CREATE POLICY "Users update own recs or admin" ON public.recommendations FOR UPDATE TO authenticated USING (public.user_owns_parcel(parcel_id) OR public.is_admin());
CREATE POLICY "Users delete own recs or admin" ON public.recommendations FOR DELETE TO authenticated USING (public.user_owns_parcel(parcel_id) OR public.is_admin());

-- Admin notes
CREATE POLICY "Read admin notes" ON public.admin_notes FOR SELECT TO authenticated USING (user_id = auth.uid() OR public.is_admin());
CREATE POLICY "Admins manage notes" ON public.admin_notes FOR INSERT TO authenticated WITH CHECK (public.is_admin());
CREATE POLICY "Admins update notes" ON public.admin_notes FOR UPDATE TO authenticated USING (public.is_admin());
CREATE POLICY "Admins delete notes" ON public.admin_notes FOR DELETE TO authenticated USING (public.is_admin());

-- ============ SEED DATA ============

-- Seed cities
INSERT INTO public.cities (name) VALUES
  ('Novi Sad'), ('Subotica'), ('Zrenjanin'), ('Pančevo'), ('Sombor'),
  ('Beograd'), ('Niš'), ('Kragujevac'), ('Čačak'), ('Valjevo');
