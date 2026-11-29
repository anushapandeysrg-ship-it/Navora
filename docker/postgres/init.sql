-- =============================================================================
-- NAVORA PostgreSQL Init Script
-- Runs once on first database container startup
-- =============================================================================

-- Enable PostGIS extension for geospatial support
CREATE EXTENSION IF NOT EXISTS postgis;
CREATE EXTENSION IF NOT EXISTS postgis_topology;

-- Enable UUID generation
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Enable pg_trgm for text search
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- Log the initialization
DO $$
BEGIN
  RAISE NOTICE 'NAVORA database initialized with PostGIS and required extensions';
END $$;
