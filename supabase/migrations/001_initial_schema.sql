-- ============================================================
-- Hotshot Platform - Initial Database Schema
-- PostgreSQL / Supabase
-- ============================================================

-- Enable UUID generation
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ============ Enums ============

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'user_role') THEN
    CREATE TYPE user_role AS ENUM ('admin', 'shipper', 'dispatcher', 'driver');
  END IF;
END$$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'load_status') THEN
    CREATE TYPE load_status AS ENUM (
      'draft', 'posted', 'claimed', 'assigned', 'accepted',
      'picked_up', 'in_transit', 'delivered', 'completed', 'cancelled'
    );
  END IF;
END$$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'trailer_type') THEN
    CREATE TYPE trailer_type AS ENUM (
      'flatbed', 'gooseneck', 'lowboy', 'step_deck', 'enclosed', 'reefer'
    );
  END IF;
END$$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'fuel_type') THEN
    CREATE TYPE fuel_type AS ENUM ('diesel', 'regular', 'midgrade', 'premium');
  END IF;
END$$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'company_type') THEN
    CREATE TYPE company_type AS ENUM ('shipper', 'trucking');
  END IF;
END$$;

-- ============ Companies ============

CREATE TABLE IF NOT EXISTS companies (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name VARCHAR(255) NOT NULL,
  company_type company_type NOT NULL,
  email VARCHAR(255),
  phone VARCHAR(50),
  address VARCHAR(255),
  city VARCHAR(100),
  state VARCHAR(50),
  zip_code VARCHAR(20),
  mc_number VARCHAR(50),
  dot_number VARCHAR(50),
  is_verified BOOLEAN DEFAULT FALSE,
  is_active BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- ============ Users ============

CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  email VARCHAR(255) UNIQUE NOT NULL,
  hashed_password VARCHAR(255) NOT NULL,
  first_name VARCHAR(100) NOT NULL,
  last_name VARCHAR(100) NOT NULL,
  phone VARCHAR(50),
  role user_role NOT NULL,
  company_id UUID REFERENCES companies(id),
  is_active BOOLEAN DEFAULT TRUE,
  is_verified BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  last_login TIMESTAMPTZ,
  assigned_vehicle_id UUID,
  current_lat DOUBLE PRECISION,
  current_lng DOUBLE PRECISION,
  location_updated_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
CREATE INDEX IF NOT EXISTS idx_users_company ON users(company_id);
CREATE INDEX IF NOT EXISTS idx_users_role ON users(role);

-- ============ Vehicles ============

CREATE TABLE IF NOT EXISTS vehicles (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  company_id UUID NOT NULL REFERENCES companies(id),
  name VARCHAR(100),
  vin VARCHAR(50),
  make VARCHAR(50),
  model VARCHAR(50),
  year INTEGER,
  truck_class INTEGER,
  max_payload_lbs INTEGER NOT NULL,
  trailer_type trailer_type,
  trailer_length_ft DOUBLE PRECISION,
  fuel_type fuel_type DEFAULT 'diesel',
  mpg_loaded DOUBLE PRECISION,
  mpg_empty DOUBLE PRECISION,
  tank_capacity_gallons DOUBLE PRECISION,
  cost_per_mile DOUBLE PRECISION,
  is_active BOOLEAN DEFAULT TRUE
);

CREATE INDEX IF NOT EXISTS idx_vehicles_company ON vehicles(company_id);

-- Add FK from users to vehicles now that vehicles table exists
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'fk_users_vehicle'
  ) THEN
    ALTER TABLE users
      ADD CONSTRAINT fk_users_vehicle FOREIGN KEY (assigned_vehicle_id) REFERENCES vehicles(id);
  END IF;
END
$$;

-- ============ Profiles ============
CREATE TABLE IF NOT EXISTS profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  first_name VARCHAR(100),
  last_name VARCHAR(100),
  email VARCHAR(255),
  role user_role,
  avatar_url TEXT,
  bio TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS driver_verifications (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,

  -- CDL info
  license_number TEXT,
  expiration_date DATE,
  issuing_state VARCHAR(50),

  -- proof (from upload)
  document_url TEXT,

  -- workflow
  status TEXT DEFAULT 'pending', -- pending, approved, rejected
  reviewed_by UUID REFERENCES users(id),
  reviewed_at TIMESTAMPTZ,
  rejection_reason TEXT,

  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Auto-update the updated_at timestamp
CREATE OR REPLACE FUNCTION update_profiles_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_trigger
    WHERE tgname = 'trigger_profiles_updated_at'
  ) THEN
    CREATE TRIGGER trigger_profiles_updated_at
      BEFORE UPDATE ON profiles
      FOR EACH ROW EXECUTE FUNCTION update_profiles_updated_at();
  END IF;
END
$$;

-- Enable RLS for the table
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS is_verified BOOLEAN DEFAULT FALSE;

-- Allow the service role (our API) full access
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_policy
    WHERE polname = 'Service role access'
      AND polrelid = 'profiles'::regclass
  ) THEN
    CREATE POLICY "Service role access" ON profiles
      FOR ALL
      USING (true);
  END IF;
END
$$;


-- ============ Loads ============

CREATE TABLE IF NOT EXISTS loads (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  reference_number VARCHAR(50) UNIQUE NOT NULL,
  shipper_company_id UUID NOT NULL REFERENCES companies(id),
  trucking_company_id UUID REFERENCES companies(id),
  driver_id UUID REFERENCES users(id),

  -- Origin
  origin_company_name VARCHAR(255),
  origin_address VARCHAR(255) NOT NULL,
  origin_city VARCHAR(100) NOT NULL,
  origin_state VARCHAR(50) NOT NULL,
  origin_zip VARCHAR(20),
  origin_lat DOUBLE PRECISION,
  origin_lng DOUBLE PRECISION,
  origin_contact_name VARCHAR(100),
  origin_contact_phone VARCHAR(50),

  -- Destination
  dest_company_name VARCHAR(255),
  dest_address VARCHAR(255) NOT NULL,
  dest_city VARCHAR(100) NOT NULL,
  dest_state VARCHAR(50) NOT NULL,
  dest_zip VARCHAR(20),
  dest_lat DOUBLE PRECISION,
  dest_lng DOUBLE PRECISION,
  dest_contact_name VARCHAR(100),
  dest_contact_phone VARCHAR(50),

  -- Schedule
  pickup_date TIMESTAMPTZ NOT NULL,
  pickup_window_start TIMESTAMPTZ,
  pickup_window_end TIMESTAMPTZ,
  delivery_date TIMESTAMPTZ,
  delivery_window_start TIMESTAMPTZ,
  delivery_window_end TIMESTAMPTZ,

  -- Freight details
  description TEXT,
  weight_lbs INTEGER NOT NULL,
  piece_count INTEGER,
  dimensions VARCHAR(100),
  commodity_type VARCHAR(100),

  -- Requirements
  trailer_type_required trailer_type,
  requires_tarping BOOLEAN DEFAULT FALSE,
  requires_chains BOOLEAN DEFAULT FALSE,
  hazmat BOOLEAN DEFAULT FALSE,
  special_instructions TEXT,

  -- Pricing
  rate_offered DOUBLE PRECISION NOT NULL,
  rate_agreed DOUBLE PRECISION,
  platform_fee DOUBLE PRECISION,

  -- Calculated fields
  distance_miles DOUBLE PRECISION,
  rate_per_mile DOUBLE PRECISION,

  -- Status
  status load_status DEFAULT 'draft',

  -- Timestamps
  created_at TIMESTAMPTZ DEFAULT NOW(),
  posted_at TIMESTAMPTZ,
  claimed_at TIMESTAMPTZ,
  assigned_at TIMESTAMPTZ,
  picked_up_at TIMESTAMPTZ,
  delivered_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_loads_reference ON loads(reference_number);
CREATE INDEX IF NOT EXISTS idx_loads_status ON loads(status);
CREATE INDEX IF NOT EXISTS idx_loads_shipper ON loads(shipper_company_id);
CREATE INDEX IF NOT EXISTS idx_loads_trucking ON loads(trucking_company_id);
CREATE INDEX IF NOT EXISTS idx_loads_driver ON loads(driver_id);

-- ============ Load Status Updates ============

CREATE TABLE IF NOT EXISTS load_status_updates (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  load_id UUID NOT NULL REFERENCES loads(id),
  user_id UUID NOT NULL REFERENCES users(id),
  status load_status NOT NULL,
  notes TEXT,
  lat DOUBLE PRECISION,
  lng DOUBLE PRECISION,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_load_status_updates_load ON load_status_updates(load_id);

-- ============ Messages ============

CREATE TABLE IF NOT EXISTS messages (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  load_id UUID NOT NULL REFERENCES loads(id),
  sender_id UUID NOT NULL REFERENCES users(id),
  content TEXT NOT NULL,
  is_read BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_messages_load ON messages(load_id);
CREATE INDEX IF NOT EXISTS idx_messages_sender ON messages(sender_id);

-- ============ Fuel Prices ============

CREATE TABLE IF NOT EXISTS fuel_prices (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  state VARCHAR(10) NOT NULL,
  city VARCHAR(100),
  fuel_type fuel_type NOT NULL,
  price_per_gallon DOUBLE PRECISION NOT NULL,
  source VARCHAR(50) DEFAULT 'manual',
  fetched_at TIMESTAMPTZ DEFAULT NOW(),
  expires_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_fuel_prices_state ON fuel_prices(state);

-- ============ Market Zones ============

CREATE TABLE IF NOT EXISTS market_zones (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  state VARCHAR(10) NOT NULL,
  city VARCHAR(100),
  avg_loads_per_day DOUBLE PRECISION DEFAULT 0,
  avg_rate_per_mile DOUBLE PRECISION DEFAULT 0,
  demand_score DOUBLE PRECISION DEFAULT 0.5,
  last_calculated_at TIMESTAMPTZ DEFAULT NOW()
);

-- ============ Updated At Trigger ============

CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_trigger
    WHERE tgname = 'update_companies_updated_at'
  ) THEN
    CREATE TRIGGER update_companies_updated_at
      BEFORE UPDATE ON companies
      FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
  END IF;
END
$$;

-- ============ Row Level Security ============

ALTER TABLE companies ENABLE ROW LEVEL SECURITY;
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE vehicles ENABLE ROW LEVEL SECURITY;
ALTER TABLE loads ENABLE ROW LEVEL SECURITY;
ALTER TABLE load_status_updates ENABLE ROW LEVEL SECURITY;
ALTER TABLE messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE fuel_prices ENABLE ROW LEVEL SECURITY;
ALTER TABLE market_zones ENABLE ROW LEVEL SECURITY;

-- Allow the service role (our API) full access
-- RLS policies are permissive for the service role key
-- The API handles authorization logic in the route handlers
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_policy
    WHERE polname = 'Service role access'
      AND polrelid = 'companies'::regclass
  ) THEN
    CREATE POLICY "Service role access" ON companies FOR ALL USING (true);
  END IF;
END
$$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_policy
    WHERE polname = 'Service role access'
      AND polrelid = 'users'::regclass
  ) THEN
    CREATE POLICY "Service role access" ON users FOR ALL USING (true);
  END IF;
END
$$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_policy
    WHERE polname = 'Service role access'
      AND polrelid = 'vehicles'::regclass
  ) THEN
    CREATE POLICY "Service role access" ON vehicles FOR ALL USING (true);
  END IF;
END
$$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_policy
    WHERE polname = 'Service role access'
      AND polrelid = 'loads'::regclass
  ) THEN
    CREATE POLICY "Service role access" ON loads FOR ALL USING (true);
  END IF;
END
$$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_policy
    WHERE polname = 'Service role access'
      AND polrelid = 'load_status_updates'::regclass
  ) THEN
    CREATE POLICY "Service role access" ON load_status_updates FOR ALL USING (true);
  END IF;
END
$$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_policy
    WHERE polname = 'Service role access'
      AND polrelid = 'messages'::regclass
  ) THEN
    CREATE POLICY "Service role access" ON messages FOR ALL USING (true);
  END IF;
END
$$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_policy
    WHERE polname = 'Service role access'
      AND polrelid = 'fuel_prices'::regclass
  ) THEN
    CREATE POLICY "Service role access" ON fuel_prices FOR ALL USING (true);
  END IF;
END
$$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_policy
    WHERE polname = 'Service role access'
      AND polrelid = 'market_zones'::regclass
  ) THEN
    CREATE POLICY "Service role access" ON market_zones FOR ALL USING (true);
  END IF;
END
$$;