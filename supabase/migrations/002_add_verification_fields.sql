-- ============================================================
-- Add CDL verification fields to profiles (for drivers)
-- and ensure company MC/DOT numbers support verification
-- ============================================================

-- Add CDL fields to profiles table for driver verification
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS cdl_number VARCHAR(50);
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS cdl_state VARCHAR(5);
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS cdl_expiration DATE;
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS cdl_verified BOOLEAN DEFAULT FALSE;

-- Index for CDL lookups
CREATE INDEX IF NOT EXISTS idx_profiles_cdl_number ON profiles(cdl_number);
CREATE INDEX IF NOT EXISTS idx_profiles_role ON profiles(role);
