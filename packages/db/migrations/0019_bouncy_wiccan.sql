ALTER TABLE "vendor_profiles" ADD COLUMN IF NOT EXISTS "safeguarding_policy_accepted_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "bookings" ADD COLUMN IF NOT EXISTS "childcare_details" jsonb;
