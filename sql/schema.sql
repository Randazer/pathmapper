-- PathMapper database schema (PostgreSQL)
-- Designed to run on any Postgres provider: Vercel Postgres, Supabase, or Neon.

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Users (kept minimal; auth provider like Clerk/NextAuth fills most profile data)
CREATE TABLE IF NOT EXISTS users (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    email TEXT UNIQUE NOT NULL,
    display_name TEXT,
    weight_kg NUMERIC(5, 2),          -- needed for accurate calorie estimates
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- A planned or completed route. Geometry is stored as GeoJSON text for
-- simplicity; if you outgrow this, PostGIS's GEOMETRY type is the upgrade path.
CREATE TABLE IF NOT EXISTS routes (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID REFERENCES users(id) ON DELETE CASCADE,
    mode TEXT NOT NULL CHECK (mode IN ('walk', 'run', 'cycle')),
    planning_method TEXT NOT NULL CHECK (planning_method IN ('distance', 'time', 'location')),
    distance_km NUMERIC(6, 2) NOT NULL,
    estimated_duration_min NUMERIC(6, 2) NOT NULL,
    elevation_gain_m NUMERIC(6, 2) DEFAULT 0,
    geometry JSONB NOT NULL,           -- GeoJSON LineString
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- A logged activity: an actual walk/run/ride someone did, linked to the
-- route they followed (or a freeform one if they didn't plan ahead).
CREATE TABLE IF NOT EXISTS activities (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID REFERENCES users(id) ON DELETE CASCADE,
    route_id UUID REFERENCES routes(id) ON DELETE SET NULL,
    mode TEXT NOT NULL CHECK (mode IN ('walk', 'run', 'cycle')),
    started_at TIMESTAMPTZ NOT NULL,
    completed_at TIMESTAMPTZ,
    distance_km NUMERIC(6, 2),
    duration_min NUMERIC(6, 2),
    avg_pace_min_per_km NUMERIC(5, 2),
    calories_burned NUMERIC(6, 1),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Push notification subscriptions (Web Push API).
-- Each browser/device a user grants permission on gets one row.
CREATE TABLE IF NOT EXISTS push_subscriptions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID REFERENCES users(id) ON DELETE CASCADE,
    endpoint TEXT NOT NULL UNIQUE,
    p256dh_key TEXT NOT NULL,
    auth_key TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_routes_user_id ON routes(user_id);
CREATE INDEX IF NOT EXISTS idx_activities_user_id ON activities(user_id);
CREATE INDEX IF NOT EXISTS idx_activities_started_at ON activities(started_at);

-- One private document per Google subject. Compare revisions to avoid lost writes.
CREATE TABLE IF NOT EXISTS pm_journal (
 subject TEXT PRIMARY KEY,
 revision INTEGER NOT NULL,
 content JSONB NOT NULL,
 updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE push_subscriptions ADD COLUMN IF NOT EXISTS next_due TIMESTAMPTZ;
ALTER TABLE push_subscriptions ADD COLUMN IF NOT EXISTS expires_at TIMESTAMPTZ;
CREATE INDEX IF NOT EXISTS pm_due ON push_subscriptions(next_due);
