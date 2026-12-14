ALTER TABLE "reviews" ADD COLUMN IF NOT EXISTS "vendor_reply" text;--> statement-breakpoint
ALTER TABLE "reviews" ADD COLUMN IF NOT EXISTS "vendor_replied_at" timestamp with time zone;