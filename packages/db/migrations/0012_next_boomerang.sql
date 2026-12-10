ALTER TABLE "vendor_profiles" ADD COLUMN "connect_charges_enabled" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "vendor_profiles" ADD COLUMN "connect_payouts_enabled" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "vendor_profiles" ADD COLUMN "connect_details_submitted" boolean DEFAULT false NOT NULL;