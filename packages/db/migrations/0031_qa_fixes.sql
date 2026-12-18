ALTER TABLE "verifications" DROP CONSTRAINT IF EXISTS "verifications_kind_check";
ALTER TABLE "verifications" ADD CONSTRAINT "verifications_kind_check" CHECK ("verifications"."kind" IN ('identity', 'business', 'dbs', 'qualification', 'reference', 'insurance'));
ALTER TABLE "safeguarding_reports" ALTER COLUMN "booking_id" DROP NOT NULL;
ALTER TABLE "support_tickets" ADD COLUMN IF NOT EXISTS "assigned_admin_id" text REFERENCES "users"("id") ON DELETE SET NULL;

-- Backfill anonymisation for pre-existing soft-deleted users
UPDATE "users"
SET
  "email" = 'deleted-' || "id" || '@anonymised.servyn.local',
  "phone" = NULL,
  "clerk_user_id" = 'deleted_' || "id",
  "is_admin" = false,
  "admin_roles" = '{}'
WHERE "status" = 'deleted'
  AND "email" NOT LIKE 'deleted-%@anonymised.servyn.local';

UPDATE "customer_profiles" cp
SET "display_name" = 'Deleted User'
FROM "users" u
WHERE cp."user_id" = u."id"
  AND u."status" = 'deleted'
  AND cp."display_name" <> 'Deleted User';

UPDATE "vendor_profiles" vp
SET "business_name" = 'Deleted Business'
FROM "users" u
WHERE vp."user_id" = u."id"
  AND u."status" = 'deleted'
  AND vp."business_name" <> 'Deleted Business';

-- Clean up placeholder coordinates (>= 85 deg) for Manchester & Chorley
UPDATE "locations"
SET "lat" = 53.6535, "lng" = -2.6326
WHERE "slug" = 'chorley' AND "lat" >= 85;

UPDATE "locations"
SET "lat" = 53.4808, "lng" = -2.2426
WHERE "slug" = 'manchester' AND "lat" >= 85;
