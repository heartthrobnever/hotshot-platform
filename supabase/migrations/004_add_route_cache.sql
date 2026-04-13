-- Add Google Maps route cache columns to the loads table.
-- The route is fetched once from the Directions API and stored here
-- so we never hit the API again for the same load.

ALTER TABLE loads ADD COLUMN IF NOT EXISTS route_polyline TEXT;
ALTER TABLE loads ADD COLUMN IF NOT EXISTS route_distance_meters INTEGER;
ALTER TABLE loads ADD COLUMN IF NOT EXISTS route_duration_seconds INTEGER;
ALTER TABLE loads ADD COLUMN IF NOT EXISTS route_via TEXT;        -- JSON array of major highway names
ALTER TABLE loads ADD COLUMN IF NOT EXISTS route_cached_at TIMESTAMPTZ;
