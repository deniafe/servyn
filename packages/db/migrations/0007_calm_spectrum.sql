CREATE TABLE "locations" (
	"id" text PRIMARY KEY NOT NULL,
	"slug" text NOT NULL,
	"name" text NOT NULL,
	"kind" text NOT NULL,
	"parent_id" text,
	"center" geometry(Geometry, 4326) NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "locations_kind_check" CHECK ("locations"."kind" IN ('city', 'area'))
);
--> statement-breakpoint
ALTER TABLE "categories" ADD COLUMN "description" text;--> statement-breakpoint
ALTER TABLE "categories" ADD COLUMN "tint" text;--> statement-breakpoint
ALTER TABLE "categories" ADD COLUMN "icon" text;--> statement-breakpoint
ALTER TABLE "categories" ADD COLUMN "sort_order" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "categories" ADD COLUMN "active" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "live_listings" ADD COLUMN "category_id" text;--> statement-breakpoint
ALTER TABLE "locations" ADD CONSTRAINT "locations_parent_id_locations_id_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."locations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "locations_slug_idx" ON "locations" USING btree ("slug");--> statement-breakpoint
CREATE INDEX "locations_kind_idx" ON "locations" USING btree ("kind");--> statement-breakpoint
CREATE INDEX "locations_parent_id_idx" ON "locations" USING btree ("parent_id");--> statement-breakpoint
CREATE INDEX "locations_center_gist_idx" ON "locations" USING gist ("center");--> statement-breakpoint
ALTER TABLE "live_listings" ADD CONSTRAINT "live_listings_category_id_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."categories"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "categories_active_idx" ON "categories" USING btree ("active");--> statement-breakpoint
ALTER TABLE "categories" ADD CONSTRAINT "categories_tint_check" CHECK ("categories"."tint" IS NULL OR "categories"."tint" IN ('peach', 'blush', 'mint', 'sky', 'lav', 'butter', 'rose', 'sage'));
--> statement-breakpoint
-- ─── U06 seed: initial category taxonomy (overview §4) + Manchester locations ───
-- Idempotent: safe to re-run; deterministic IDs so parent links are stable.
INSERT INTO "categories" ("id", "parent_id", "slug", "name", "kind", "trust_tier", "description", "tint", "icon", "sort_order", "active") VALUES
  ('cat_seed_01', NULL, 'hair-beauty', 'Hair & Beauty', 'service', 'standard', 'Hair styling, braiding, locticians, natural hair care, wig services, makeup, nails and beauty treatments.', 'peach', 'scissors', 1, true),
  ('cat_seed_02', NULL, 'barbering-grooming', 'Barbering & Grooming', 'service', 'standard', 'Barbers, haircuts, beard grooming and related personal grooming services.', 'blush', 'sparkles', 2, true),
  ('cat_seed_03', NULL, 'events-celebrations', 'Events & Celebrations', 'service', 'standard', 'Event planners and coordinators for birthdays, weddings, naming ceremonies, owambe and other celebrations.', 'rose', 'party-popper', 3, true),
  ('cat_seed_04', NULL, 'event-decoration', 'Event Decoration & Styling', 'service', 'standard', 'Balloon decor, backdrops, table styling and venue dressing.', 'lav', 'palette', 4, true),
  ('cat_seed_05', NULL, 'event-rentals', 'Event Rentals', 'service', 'standard', 'Chairs, tables, tents and marquees, linen, sound, lighting and staging hire.', 'butter', 'armchair', 5, true),
  ('cat_seed_06', NULL, 'djs-mcs', 'DJs & MCs', 'service', 'standard', 'DJs, MCs and hosts, live musicians and other performers.', 'sky', 'music', 6, true),
  ('cat_seed_07', NULL, 'catering-food', 'Catering & Food', 'service', 'standard', 'Caterers, small chops and party food, personal chefs.', 'sage', 'utensils', 7, true),
  ('cat_seed_08', NULL, 'cakes-baking', 'Cakes & Baking', 'service', 'standard', 'Celebration cakes, pastries and other bakes.', 'peach', 'cake', 8, true),
  ('cat_seed_09', NULL, 'childcare-family', 'Childcare & Family Support', 'service', 'enhanced', 'Babysitting, childminding, in-home childcare and other family-support services. Providers in this category complete additional verification checks.', 'sky', 'baby', 9, true),
  ('cat_seed_10', NULL, 'fashion-tailoring', 'Fashion & Tailoring', 'service', 'standard', 'Tailors, fashion designers, clothing alterations, repairs, custom outfits and fittings.', 'lav', 'shirt', 10, true),
  ('cat_seed_11', NULL, 'home-services', 'Home Services', 'service', 'standard', 'Home cleaning, deep cleaning, domestic help and other household services.', 'mint', 'wrench', 11, true),
  ('cat_seed_12', NULL, 'other-local-services', 'Other Local Services', 'service', 'standard', 'An expandable home for additional professional, lifestyle and specialist services as demand is validated.', 'mint', 'heart-handshake', 12, true),
  ('cat_seed_13', 'cat_seed_01', 'braids-locs', 'Braiding & Locs', 'service', 'standard', 'Box braids, cornrows, twists, locs and protective styling.', 'peach', 'scissors', 1, true),
  ('cat_seed_14', 'cat_seed_01', 'natural-hair', 'Natural Hair Care', 'service', 'standard', 'Natural hair treatments, washes, trims and maintenance.', 'peach', 'sparkles', 2, true),
  ('cat_seed_15', 'cat_seed_01', 'makeup-nails', 'Makeup & Nails', 'service', 'standard', 'Occasion makeup, nails and beauty treatments.', 'peach', 'palette', 3, true),
  ('cat_seed_16', 'cat_seed_07', 'small-chops', 'Small Chops & Party Food', 'service', 'standard', 'Small chops, party trays and event catering.', 'sage', 'utensils', 1, true),
  ('cat_seed_17', 'cat_seed_07', 'personal-chefs', 'Personal Chefs', 'service', 'standard', 'Private and personal chef services for homes and events.', 'sage', 'chef-hat', 2, true),
  ('cat_seed_18', NULL, 'african-market', 'African Market', 'product', 'standard', 'African food and pantry goods, fashion, fabrics, accessories, beauty products, crafts, homeware and other culturally relevant products; individual and bulk listings.', 'butter', 'store', 1, true),
  ('cat_seed_19', 'cat_seed_18', 'food-pantry', 'Food & Pantry', 'product', 'standard', 'African and Afro-Caribbean food staples, grains, spices, sauces and drinks.', 'sage', 'shopping-basket', 1, true),
  ('cat_seed_20', 'cat_seed_18', 'beauty-care', 'Beauty & Care', 'product', 'standard', 'Shea butter, black soap, hair care and skincare rooted in African traditions.', 'blush', 'sparkles', 2, true),
  ('cat_seed_21', 'cat_seed_18', 'fashion-textiles', 'Fashion & Textiles', 'product', 'standard', 'Ankara, kente, lace and other fabrics, plus ready-to-wear fashion and accessories.', 'lav', 'shirt', 3, true),
  ('cat_seed_22', 'cat_seed_18', 'home-living', 'Home & Living', 'product', 'standard', 'Homeware, art, textiles and decor for an African-inspired home.', 'mint', 'home', 4, true),
  ('cat_seed_23', 'cat_seed_18', 'arts-crafts', 'Arts & Crafts', 'product', 'standard', 'Handmade crafts, beads, carvings, art and culturally made goods.', 'rose', 'palette', 5, true)
ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "locations" ("id", "slug", "name", "kind", "parent_id", "center", "active", "sort_order") VALUES
  ('loc_seed_01', 'manchester', 'Manchester', 'city', NULL, ST_GeomFromText('POINT(-2.2426 53.4808)', 4326), true, 0),
  ('loc_seed_02', 'hulme', 'Hulme', 'area', 'loc_seed_01', ST_GeomFromText('POINT(-2.2499 53.4631)', 4326), true, 1),
  ('loc_seed_03', 'salford', 'Salford', 'area', 'loc_seed_01', ST_GeomFromText('POINT(-2.2901 53.4875)', 4326), true, 2),
  ('loc_seed_04', 'cheetham-hill', 'Cheetham Hill', 'area', 'loc_seed_01', ST_GeomFromText('POINT(-2.2442 53.5051)', 4326), true, 3),
  ('loc_seed_05', 'levenshulme', 'Levenshulme', 'area', 'loc_seed_01', ST_GeomFromText('POINT(-2.1904 53.4422)', 4326), true, 4),
  ('loc_seed_06', 'moss-side', 'Moss Side', 'area', 'loc_seed_01', ST_GeomFromText('POINT(-2.2422 53.4573)', 4326), true, 5),
  ('loc_seed_07', 'ardwick', 'Ardwick', 'area', 'loc_seed_01', ST_GeomFromText('POINT(-2.2194 53.4697)', 4326), true, 6),
  ('loc_seed_08', 'chorlton', 'Chorlton', 'area', 'loc_seed_01', ST_GeomFromText('POINT(-2.2738 53.4408)', 4326), true, 7),
  ('loc_seed_09', 'trafford', 'Trafford', 'area', 'loc_seed_01', ST_GeomFromText('POINT(-2.3095 53.4648)', 4326), true, 8),
  ('loc_seed_10', 'gorton', 'Gorton', 'area', 'loc_seed_01', ST_GeomFromText('POINT(-2.1695 53.4622)', 4326), true, 9),
  ('loc_seed_11', 'oldham', 'Oldham', 'area', 'loc_seed_01', ST_GeomFromText('POINT(-2.1114 53.5409)', 4326), true, 10)
ON CONFLICT ("slug") DO NOTHING;
