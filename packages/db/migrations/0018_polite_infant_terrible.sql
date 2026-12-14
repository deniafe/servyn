-- U20 expand-only: idempotent guard for notification_preferences column
-- (already added by 0017_notif_prefs.sql with ADD COLUMN IF NOT EXISTS;
--  drizzle-kit regenerated this because 0017 was manually authored outside drizzle's schema tracker)
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "notification_preferences" jsonb DEFAULT '{}'::jsonb NOT NULL;
