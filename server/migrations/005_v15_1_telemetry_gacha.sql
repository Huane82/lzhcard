-- LZHCard v15.1 Migration: Player Telemetry Analytics & 3D World Gacha Inventory

CREATE TABLE IF NOT EXISTS telemetry_events (
  id BIGSERIAL PRIMARY KEY,
  user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  event_type TEXT NOT NULL,
  platform TEXT NOT NULL DEFAULT 'web_desktop',
  env TEXT NOT NULL DEFAULT 'prod',
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_telemetry_created ON telemetry_events (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_telemetry_type ON telemetry_events (event_type, created_at DESC);

CREATE TABLE IF NOT EXISTS user_world3d_gacha (
  user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  traveler_gender TEXT NOT NULL DEFAULT 'female' CHECK (traveler_gender IN ('male', 'female')),
  equipped_char_id TEXT NOT NULL DEFAULT 'traveler_female',
  equipped_weapon_id TEXT NOT NULL DEFAULT 'starter_sword',
  owned_chars JSONB NOT NULL DEFAULT '["traveler_female","traveler_male"]'::jsonb,
  owned_weapons JSONB NOT NULL DEFAULT '["starter_sword"]'::jsonb,
  pity_4star INTEGER NOT NULL DEFAULT 0,
  pity_5star INTEGER NOT NULL DEFAULT 0,
  total_wishes INTEGER NOT NULL DEFAULT 0,
  achievements JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
