-- Aye Auto - Supabase Database Schema
-- Run this SQL in your Supabase SQL Editor
-- Version: 2.0 - Fixed for email-based auth

-- ============================================
-- EXTENSIONS
-- ============================================
-- Enable necessary extensions
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "postgis";

-- ============================================
-- PROFILES TABLE
-- ============================================
-- User profiles for passengers and drivers
-- Note: phone is now optional (nullable) since we use email for auth
DROP TABLE IF EXISTS profiles CASCADE;
CREATE TABLE profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  phone TEXT, -- Optional - can be added later
  user_type TEXT NOT NULL DEFAULT 'passenger' CHECK (user_type IN ('passenger', 'driver')),
  full_name TEXT,
  vehicle_number TEXT,
  vehicle_model TEXT,
  is_available BOOLEAN DEFAULT false,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Index for faster profile lookups
CREATE INDEX IF NOT EXISTS idx_profiles_email ON profiles(email);
CREATE INDEX IF NOT EXISTS idx_profiles_user_type ON profiles(user_type);
CREATE INDEX IF NOT EXISTS idx_profiles_is_available ON profiles(is_available) WHERE user_type = 'driver';

-- ============================================
-- DRIVER LOCATIONS TABLE
-- ============================================
-- Real-time GPS locations of drivers
DROP TABLE IF EXISTS driver_locations CASCADE;
CREATE TABLE driver_locations (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  driver_id UUID NOT NULL UNIQUE REFERENCES profiles(id) ON DELETE CASCADE,
  latitude DOUBLE PRECISION NOT NULL,
  longitude DOUBLE PRECISION NOT NULL,
  heading DOUBLE PRECISION,
  speed DOUBLE PRECISION,
  accuracy DOUBLE PRECISION DEFAULT 0,
  timestamp TIMESTAMPTZ DEFAULT NOW()
);

-- Index for spatial queries
CREATE INDEX IF NOT EXISTS idx_driver_locations_driver ON driver_locations(driver_id);
CREATE INDEX IF NOT EXISTS idx_driver_locations_timestamp ON driver_locations(timestamp);

-- ============================================
-- PASSENGER LOCATIONS TABLE
-- ============================================
-- Real-time GPS locations of passengers sharing location with drivers
DROP TABLE IF EXISTS passenger_locations CASCADE;
CREATE TABLE passenger_locations (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  passenger_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  driver_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  latitude DOUBLE PRECISION NOT NULL,
  longitude DOUBLE PRECISION NOT NULL,
  accuracy DOUBLE PRECISION DEFAULT 0,
  timestamp TIMESTAMPTZ DEFAULT NOW(),
  is_sharing BOOLEAN DEFAULT true
);

-- Index for spatial queries
CREATE INDEX IF NOT EXISTS idx_passenger_locations_passenger ON passenger_locations(passenger_id);
CREATE INDEX IF NOT EXISTS idx_passenger_locations_driver ON passenger_locations(driver_id);
CREATE INDEX IF NOT EXISTS idx_passenger_locations_timestamp ON passenger_locations(timestamp);

-- ============================================
-- FARE CONFIG TABLE
-- ============================================
-- Fare configuration settings
DROP TABLE IF EXISTS fare_config CASCADE;
CREATE TABLE fare_config (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  base_fare DECIMAL(10, 2) NOT NULL DEFAULT 25.00,
  per_km_rate DECIMAL(10, 2) NOT NULL DEFAULT 10.00,
  per_minute_rate DECIMAL(10, 2) NOT NULL DEFAULT 1.00,
  minimum_fare DECIMAL(10, 2) NOT NULL DEFAULT 25.00,
  night_surcharge DECIMAL(10, 2) DEFAULT 10.00,
  night_start_hour INTEGER DEFAULT 22,
  night_end_hour INTEGER DEFAULT 5,
  effective_from TIMESTAMPTZ DEFAULT NOW(),
  is_active BOOLEAN DEFAULT true
);

-- ============================================
-- TRIPS TABLE
-- ============================================
-- Trip records between passengers and drivers
DROP TABLE IF EXISTS trips CASCADE;
CREATE TABLE trips (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  passenger_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  driver_id UUID REFERENCES profiles(id) ON DELETE SET NULL,
  pickup_latitude DOUBLE PRECISION NOT NULL,
  pickup_longitude DOUBLE PRECISION NOT NULL,
  dropoff_latitude DOUBLE PRECISION,
  dropoff_longitude DOUBLE PRECISION,
  pickup_address TEXT,
  dropoff_address TEXT,
  estimated_fare DECIMAL(10, 2),
  actual_fare DECIMAL(10, 2),
  distance_km DECIMAL(10, 2),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'in_progress', 'completed', 'cancelled')),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  started_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ
);

-- Index for trip queries
CREATE INDEX IF NOT EXISTS idx_trips_passenger ON trips(passenger_id);
CREATE INDEX IF NOT EXISTS idx_trips_driver ON trips(driver_id);
CREATE INDEX IF NOT EXISTS idx_trips_status ON trips(status);
CREATE INDEX IF NOT EXISTS idx_trips_created_at ON trips(created_at);

-- ============================================
-- ROW LEVEL SECURITY (RLS)
-- ============================================
-- Enable RLS
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE driver_locations ENABLE ROW LEVEL SECURITY;
ALTER TABLE passenger_locations ENABLE ROW LEVEL SECURITY;
ALTER TABLE fare_config ENABLE ROW LEVEL SECURITY;
ALTER TABLE trips ENABLE ROW LEVEL SECURITY;

-- Profiles RLS Policies
DROP POLICY IF EXISTS "Users can view own profile" ON profiles;
CREATE POLICY "Users can view own profile" ON profiles
  FOR SELECT USING (auth.uid() = id);

DROP POLICY IF EXISTS "Users can update own profile" ON profiles;
CREATE POLICY "Users can update own profile" ON profiles
  FOR UPDATE USING (auth.uid() = id);

DROP POLICY IF EXISTS "Anyone can view driver profiles" ON profiles;
CREATE POLICY "Public can view basic driver info" ON profiles
  FOR SELECT USING (
    user_type = 'driver' AND is_available = true
  );

-- Note: In a production app, the above should be restricted further
-- or used with a VIEW to hide sensitive columns like 'phone' or 'email'
-- from users who don't have an active trip with that driver.

DROP POLICY IF EXISTS "Anyone can view available drivers" ON profiles;
CREATE POLICY "Anyone can view available drivers" ON profiles
  FOR SELECT USING (user_type = 'driver' AND is_available = true);

-- Driver Locations RLS Policies
DROP POLICY IF EXISTS "Drivers can update own location" ON driver_locations;
CREATE POLICY "Drivers can update own location" ON driver_locations
  FOR ALL USING (
    driver_id = auth.uid()
  );

DROP POLICY IF EXISTS "Authenticated users can view driver locations" ON driver_locations;
CREATE POLICY "View online driver locations" ON driver_locations
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM profiles 
      WHERE profiles.id = driver_locations.driver_id 
      AND profiles.is_available = true
    )
  );

-- Passenger Locations RLS Policies
DROP POLICY IF EXISTS "Passengers manage own location" ON passenger_locations;
CREATE POLICY "Passengers manage own location" ON passenger_locations
  FOR ALL USING (auth.uid() = passenger_id);

DROP POLICY IF EXISTS "Drivers can view assigned passenger location" ON passenger_locations;
CREATE POLICY "Drivers can view assigned passenger location" ON passenger_locations
  FOR SELECT USING (auth.uid() = driver_id);

-- Fare Config RLS Policies
DROP POLICY IF EXISTS "Anyone can view fare config" ON fare_config;
CREATE POLICY "Anyone can view fare config" ON fare_config
  FOR SELECT USING (is_active = true);

-- Trips RLS Policies
DROP POLICY IF EXISTS "Users can view own trips" ON trips;
CREATE POLICY "Users can view own trips" ON trips
  FOR SELECT USING (
    auth.uid() = passenger_id OR auth.uid() = driver_id
  );

DROP POLICY IF EXISTS "Users can create trips" ON trips;
CREATE POLICY "Users can create trips" ON trips
  FOR INSERT WITH CHECK (auth.uid() = passenger_id);

DROP POLICY IF EXISTS "Drivers can update trip status" ON trips;
CREATE POLICY "Drivers can update trip status" ON trips
  FOR UPDATE USING (
    auth.uid() = driver_id OR auth.uid() = passenger_id
  );

-- ============================================
-- REALTIME CONFIGURATION
-- ============================================
-- Enable realtime for driver_locations
ALTER PUBLICATION supabase_realtime ADD TABLE driver_locations;

-- Enable realtime for passenger_locations
ALTER PUBLICATION supabase_realtime ADD TABLE passenger_locations;

-- Enable realtime for trips
ALTER PUBLICATION supabase_realtime ADD TABLE trips;

-- ============================================
-- FUNCTIONS
-- ============================================

-- Function to calculate distance between two points (Haversine formula)
CREATE OR REPLACE FUNCTION calculate_distance(
  lat1 DOUBLE PRECISION,
  lon1 DOUBLE PRECISION,
  lat2 DOUBLE PRECISION,
  lon2 DOUBLE PRECISION
)
RETURNS DOUBLE PRECISION AS $$
DECLARE
  earth_radius_km CONSTANT DOUBLE PRECISION := 6371;
  d_lat DOUBLE PRECISION;
  d_lon DOUBLE PRECISION;
  a DOUBLE PRECISION;
  c DOUBLE PRECISION;
BEGIN
  d_lat := RADIANS(lat2 - lat1);
  d_lon := RADIANS(lon2 - lon1);
  a := SIN(d_lat / 2) * SIN(d_lat / 2) +
       COS(RADIANS(lat1)) * COS(RADIANS(lat2)) *
       SIN(d_lon / 2) * SIN(d_lon / 2);
  c := 2 * ATAN2(SQRT(a), SQRT(1 - a));
  RETURN earth_radius_km * c;
END;
$$ LANGUAGE plpgsql IMMUTABLE;

-- Function to find nearby drivers
CREATE OR REPLACE FUNCTION find_nearby_drivers(
  pickup_lat DOUBLE PRECISION,
  pickup_lon DOUBLE PRECISION,
  search_radius_km DOUBLE PRECISION DEFAULT 5,
  limit_count INTEGER DEFAULT 10
)
RETURNS TABLE (
  driver_id UUID,
  distance_km DOUBLE PRECISION,
  latitude DOUBLE PRECISION,
  longitude DOUBLE PRECISION
) AS $$
BEGIN
  RETURN QUERY
  SELECT
    dl.driver_id,
    calculate_distance(pickup_lat, pickup_lon, dl.latitude, dl.longitude) AS distance_km,
    dl.latitude,
    dl.longitude
  FROM driver_locations dl
  INNER JOIN profiles p ON p.id = dl.driver_id
  WHERE p.is_available = true
    AND p.user_type = 'driver'
    AND calculate_distance(pickup_lat, pickup_lon, dl.latitude, dl.longitude) <= search_radius_km
  ORDER BY distance_km ASC
  LIMIT limit_count;
END;
$$ LANGUAGE plpgsql;

-- Function to calculate fare
CREATE OR REPLACE FUNCTION calculate_fare(
  distance_km DOUBLE PRECISION,
  duration_minutes INTEGER,
  pickup_time TIMESTAMPTZ DEFAULT NOW()
)
RETURNS DECIMAL(10, 2) AS $$
DECLARE
  config fare_config%ROWTYPE;
  fare DECIMAL(10, 2);
  is_night BOOLEAN;
BEGIN
  -- Get active fare config
  SELECT * INTO config
  FROM fare_config
  WHERE is_active = true
  ORDER BY effective_from DESC
  LIMIT 1;

  IF config IS NULL THEN
    -- Default fare values if no config exists
    config.base_fare := 25.00;
    config.per_km_rate := 10.00;
    config.per_minute_rate := 1.00;
    config.minimum_fare := 25.00;
    config.night_surcharge := 10.00;
    config.night_start_hour := 22;
    config.night_end_hour := 5;
  END IF;

  -- Calculate base fare
  fare := config.base_fare +
          (distance_km * config.per_km_rate) +
          (duration_minutes * config.per_minute_rate);

  -- Apply minimum fare
  IF fare < config.minimum_fare THEN
    fare := config.minimum_fare;
  END IF;

  -- Check if night surcharge applies
  is_night := EXTRACT(HOUR FROM pickup_time) >= config.night_start_hour
           OR EXTRACT(HOUR FROM pickup_time) < config.night_end_hour;

  IF is_night THEN
    fare := fare + config.night_surcharge;
  END IF;

  RETURN ROUND(fare, 2);
END;
$$ LANGUAGE plpgsql IMMUTABLE;

-- ============================================
-- TRIGGERS
-- ============================================

-- Drop existing triggers first (to avoid dependency issues)
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
DROP TRIGGER IF EXISTS profiles_updated_at ON profiles;

-- Drop existing functions
DROP FUNCTION IF EXISTS handle_new_user();
DROP FUNCTION IF EXISTS update_profile_timestamp();

-- Trigger to create profile on user signup
DROP FUNCTION IF EXISTS handle_new_user();
CREATE OR REPLACE FUNCTION handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.profiles (id, email, phone, user_type)
  VALUES (
    NEW.id,
    NEW.email,
    NEW.raw_user_meta_data->>'phone',
    COALESCE(NEW.raw_user_meta_data->>'user_type', 'passenger')
  );
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Create trigger for auth.users
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION handle_new_user();

-- Trigger to update timestamp on profile update
DROP FUNCTION IF EXISTS update_profile_timestamp();
CREATE OR REPLACE FUNCTION update_profile_timestamp()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS profiles_updated_at ON profiles;
CREATE TRIGGER profiles_updated_at
  BEFORE UPDATE ON profiles
  FOR EACH ROW EXECUTE FUNCTION update_profile_timestamp();

-- ============================================
-- DEFAULT DATA
-- ============================================

-- Insert default fare configuration
INSERT INTO fare_config (
  base_fare,
  per_km_rate,
  per_minute_rate,
  minimum_fare,
  night_surcharge,
  night_start_hour,
  night_end_hour,
  effective_from,
  is_active
) VALUES (
  25.00,   -- base_fare (INR)
  10.00,   -- per_km_rate (INR)
  1.00,    -- per_minute_rate (INR)
  25.00,   -- minimum_fare (INR)
  10.00,   -- night_surcharge (INR)
  22,      -- night_start_hour
  5,       -- night_end_hour
  NOW(),   -- effective_from
  true     -- is_active
) ON CONFLICT DO NOTHING;

-- ============================================
-- COMMENTS
-- ============================================

COMMENT ON TABLE profiles IS 'User profiles for passengers and drivers';
COMMENT ON TABLE driver_locations IS 'Real-time GPS locations of drivers';
COMMENT ON TABLE fare_config IS 'Fare configuration settings';
COMMENT ON TABLE trips IS 'Trip records between passengers and drivers';

COMMENT ON FUNCTION calculate_distance IS 'Calculate distance between two GPS coordinates using Haversine formula';
COMMENT ON FUNCTION find_nearby_drivers IS 'Find available drivers within a given radius';
COMMENT ON FUNCTION calculate_fare IS 'Calculate fare based on distance, time, and fare config';
