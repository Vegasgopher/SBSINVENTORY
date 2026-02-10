-- SBS Cordova Inventory - PostgreSQL Schema

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- Inventory items catalog
CREATE TABLE IF NOT EXISTS inventory_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  item_number VARCHAR(100) UNIQUE NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  category VARCHAR(100) NOT NULL DEFAULT '',
  uom VARCHAR(20) NOT NULL DEFAULT 'EA',
  notes TEXT NOT NULL DEFAULT ''
);

-- Stock quantities by location
CREATE TABLE IF NOT EXISTS item_locations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  item_number VARCHAR(100) NOT NULL,
  location VARCHAR(100) NOT NULL,
  qoh INTEGER NOT NULL DEFAULT 0,
  UNIQUE(item_number, location)
);

-- Audit trail
CREATE TABLE IF NOT EXISTS audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  item_number VARCHAR(100) NOT NULL,
  type VARCHAR(20) NOT NULL,
  from_location VARCHAR(100),
  to_location VARCHAR(100),
  quantity INTEGER NOT NULL DEFAULT 0,
  notes TEXT NOT NULL DEFAULT ''
);

-- Category master data
CREATE TABLE IF NOT EXISTS categories (
  name VARCHAR(100) PRIMARY KEY
);

-- Location master data
CREATE TABLE IF NOT EXISTS master_locations (
  name VARCHAR(100) PRIMARY KEY
);

-- Indexes for common queries
CREATE INDEX IF NOT EXISTS idx_item_locations_item ON item_locations(item_number);
CREATE INDEX IF NOT EXISTS idx_audit_logs_item ON audit_logs(item_number);
CREATE INDEX IF NOT EXISTS idx_audit_logs_timestamp ON audit_logs(timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_type ON audit_logs(type);

-- Seed default categories
INSERT INTO categories (name) VALUES
  ('FISH MEAL/OIL'), ('PLT'), ('FROZENPOLY'), ('MISC'), ('CANNERY'),
  ('FRESH'), ('VACPAC'), ('TOTE'), ('SALT')
ON CONFLICT DO NOTHING;

-- Seed default locations
INSERT INTO master_locations (name) VALUES
  ('MAIN-WH'), ('COLD-STORAGE'), ('DOCK-1'), ('DOCK-2'), ('PLANT-A')
ON CONFLICT DO NOTHING;
