-- U24: seller storefront + product stock alerts (expand-only, idempotent)
CREATE TABLE IF NOT EXISTS "product_stock_alerts" (
	"id" text PRIMARY KEY NOT NULL,
	"product_id" text NOT NULL,
	"email" text NOT NULL,
	"user_id" text,
	"notified_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
DO $$ BEGIN
	ALTER TABLE "product_stock_alerts" ADD CONSTRAINT "product_stock_alerts_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
--> statement-breakpoint
DO $$ BEGIN
	ALTER TABLE "product_stock_alerts" ADD CONSTRAINT "product_stock_alerts_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "product_stock_alerts_product_idx" ON "product_stock_alerts" USING btree ("product_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "product_stock_alerts_notified_idx" ON "product_stock_alerts" USING btree ("notified_at");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "product_stock_alerts_product_email_idx" ON "product_stock_alerts" USING btree ("product_id",lower("email"));
--> statement-breakpoint
ALTER TABLE "vendor_profiles" ADD COLUMN IF NOT EXISTS "seller_storefront" jsonb;
--> statement-breakpoint
-- Folds the U23 search_vector change into the journaled chain (the hand-written
-- 0020 file predates its snapshot), so db:migrate applies it exactly once.
ALTER TABLE "products" ADD COLUMN IF NOT EXISTS "search_vector" tsvector
	GENERATED ALWAYS AS (
		to_tsvector('english', coalesce(title, '') || ' ' || coalesce(description, ''))
	) STORED;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "products_search_vector_gin_idx" ON "products" USING gin(search_vector);
--> statement-breakpoint
ALTER TABLE "support_tickets" DROP CONSTRAINT IF EXISTS "support_tickets_queue_check";
--> statement-breakpoint
ALTER TABLE "support_tickets" ADD CONSTRAINT "support_tickets_queue_check" CHECK ("support_tickets"."queue" IN ('general', 'payments', 'disputes', 'safety', 'technical', 'listing_reports'));
