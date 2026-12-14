-- U29: Admin console — fee_config singleton table + extend listing_status values
-- Migration: 0026_admin_fee_config

-- ── fee_config ────────────────────────────────────────────────────────────────
-- Singleton row (id = 'singleton') stores the platform fee configuration.
-- Replaces the environment-variable-only approach from U13/U28 (AD-32).
CREATE TABLE IF NOT EXISTS "fee_config" (
  "id" text PRIMARY KEY DEFAULT 'singleton',
  "model" text NOT NULL,
  "pct_bps" integer NOT NULL,
  "updated_by" text REFERENCES "users"("id"),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT "fee_config_model_check" CHECK ("model" IN ('on_top', 'taken_out')),
  CONSTRAINT "fee_config_pct_bps_check" CHECK ("pct_bps" >= 0 AND "pct_bps" <= 10000)
);

-- Seed the default: taken_out 10% (1000 bps) — matches AD-28
INSERT INTO "fee_config" ("id", "model", "pct_bps")
VALUES ('singleton', 'taken_out', 1000)
ON CONFLICT ("id") DO NOTHING;

-- ── extend listing_status constraints ─────────────────────────────────────────
-- Add 'flagged' and 'edit_requested' as valid listing_status values.
-- Since these are text CHECK constraints (not PG ENUMs), we drop and recreate.
ALTER TABLE "services"
  DROP CONSTRAINT IF EXISTS "services_listing_status_check";
ALTER TABLE "services"
  ADD CONSTRAINT "services_listing_status_check"
  CHECK ("listing_status" IN ('draft', 'active', 'paused', 'deleted', 'flagged', 'edit_requested'));

ALTER TABLE "products"
  DROP CONSTRAINT IF EXISTS "products_listing_status_check";
ALTER TABLE "products"
  ADD CONSTRAINT "products_listing_status_check"
  CHECK ("listing_status" IN ('draft', 'active', 'paused', 'deleted', 'flagged', 'edit_requested'));

-- ── extend export_jobs kind constraint ────────────────────────────────────────
ALTER TABLE "export_jobs"
  DROP CONSTRAINT IF EXISTS "export_jobs_kind_check";
ALTER TABLE "export_jobs"
  ADD CONSTRAINT "export_jobs_kind_check"
  CHECK ("kind" IN ('transactions', 'bookings', 'tax_summary', 'gdpr_export', 'audit_log'));

-- ── support_tickets body column ───────────────────────────────────────────────
-- Add optional body and notes columns used by the support inbox (U29)
ALTER TABLE "support_tickets"
  ADD COLUMN IF NOT EXISTS "body" text,
  ADD COLUMN IF NOT EXISTS "notes" jsonb;

-- ── fee_waivers nullable vendor_id (platform-wide waivers) ────────────────────
ALTER TABLE "fee_waivers"
  ALTER COLUMN "vendor_id" DROP NOT NULL;
