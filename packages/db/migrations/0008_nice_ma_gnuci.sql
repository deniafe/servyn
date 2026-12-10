ALTER TABLE "vendor_profiles" ADD COLUMN IF NOT EXISTS "gallery_images" jsonb;--> statement-breakpoint
ALTER TABLE "vendor_profiles" ADD COLUMN IF NOT EXISTS "social_links" jsonb;--> statement-breakpoint
ALTER TABLE "vendor_profiles" ADD COLUMN IF NOT EXISTS "policies_text" text;--> statement-breakpoint
ALTER TABLE "vendor_profiles" ADD COLUMN IF NOT EXISTS "booking_model" text DEFAULT 'request' NOT NULL;--> statement-breakpoint
ALTER TABLE "vendor_profiles" ADD COLUMN IF NOT EXISTS "category_id" text;--> statement-breakpoint
ALTER TABLE "services" ADD COLUMN IF NOT EXISTS "add_ons" jsonb;--> statement-breakpoint
ALTER TABLE "services" ADD COLUMN IF NOT EXISTS "deposit_minor" integer;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "vendor_profiles_category_id_idx" ON "vendor_profiles" USING btree ("category_id");--> statement-breakpoint
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'vendor_profiles_booking_model_check'
  ) THEN
    ALTER TABLE "vendor_profiles"
      ADD CONSTRAINT "vendor_profiles_booking_model_check"
      CHECK ("vendor_profiles"."booking_model" IN ('request', 'instant', 'quote'));
  END IF;
END $$;--> statement-breakpoint
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'vendor_profiles_category_id_categories_id_fk'
  ) THEN
    ALTER TABLE "vendor_profiles"
      ADD CONSTRAINT "vendor_profiles_category_id_categories_id_fk"
      FOREIGN KEY ("category_id") REFERENCES "public"."categories"("id")
      ON DELETE SET NULL ON UPDATE NO ACTION;
  END IF;
END $$;