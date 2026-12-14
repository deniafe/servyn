import { sql } from "drizzle-orm";
import type { AnyPgColumn } from "drizzle-orm/pg-core";
import {
  boolean,
  check,
  customType,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";

/**
 * Read-only tsvector column type for Drizzle.
 * The column is GENERATED ALWAYS AS … STORED and must never appear in
 * INSERT or UPDATE statements. It is declared here only for SELECT queries.
 * Nullable because generated columns return null on rows that pre-date the migration.
 */
const tsvector = customType<{ data: string | null }>({
  dataType() {
    return "tsvector";
  },
});
import { geometry } from "../geometry";
import { vendorProfiles, users } from "./identity";

// ── categories ────────────────────────────────────────────────────────────────
export const categories = pgTable(
  "categories",
  {
    id: text("id").primaryKey(), // ULID
    parentId: text("parent_id"), // self-referential — no FK to avoid circular
    slug: text("slug").notNull(),
    name: text("name").notNull(),
    kind: text("kind").notNull().$type<"service" | "product">(),
    trustTier: text("trust_tier").notNull().default("standard").$type<"standard" | "enhanced">(),
    description: text("description"), // SEO intro copy (U08 category pages)
    tint: text("tint"), // soft-bg tile tint key: peach|blush|mint|sky|lav|butter|rose|sage
    icon: text("icon"), // lucide icon key rendered via a typed map in apps/web
    sortOrder: integer("sort_order").notNull().default(0),
    active: boolean("active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("categories_slug_idx").on(t.slug),
    index("categories_kind_idx").on(t.kind),
    index("categories_parent_id_idx").on(t.parentId),
    index("categories_active_idx").on(t.active),
    check("categories_kind_check", sql`${t.kind} IN ('service', 'product')`),
    check("categories_trust_tier_check", sql`${t.trustTier} IN ('standard', 'enhanced')`),
    check(
      "categories_tint_check",
      sql`${t.tint} IS NULL OR ${t.tint} IN ('peach', 'blush', 'mint', 'sky', 'lav', 'butter', 'rose', 'sage')`,
    ),
  ],
);

export type CategoryRow = typeof categories.$inferSelect;
export type NewCategoryRow = typeof categories.$inferInsert;

// ── services ──────────────────────────────────────────────────────────────────
export const services = pgTable(
  "services",
  {
    id: text("id").primaryKey(), // ULID
    vendorId: text("vendor_id")
      .notNull()
      .references(() => vendorProfiles.id),
    categoryId: text("category_id")
      .notNull()
      .references(() => categories.id),
    slug: text("slug").notNull(),
    title: text("title").notNull(),
    description: text("description"),
    durationMinutes: integer("duration_minutes").notNull(),
    priceMinor: integer("price_minor").notNull(), // pence
    images: jsonb("images"), // parsed with ServiceImagesSchema at repo
    serviceArea: geometry("service_area"),
    bookingModel: text("booking_model")
      .notNull()
      .default("request")
      .$type<"request" | "instant" | "quote">(),
    listingStatus: text("listing_status")
      .notNull()
      .default("draft")
      .$type<"draft" | "active" | "paused" | "deleted" | "flagged" | "edit_requested">(),
    // U07 expand-only additions
    addOns: jsonb("add_ons"), // parsed with ServiceAddOnsSchema at repo
    depositMinor: integer("deposit_minor"), // optional deposit in pence
    // U09 expand-only: generated FTS column — read-only, never in INSERT/UPDATE
    searchVector: tsvector("search_vector"),
    // U11 expand-only: per-service availability config
    leadTimeMinutes: integer("lead_time_minutes").notNull().default(0),
    bufferMinutes: integer("buffer_minutes").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("services_slug_idx").on(t.slug),
    index("services_vendor_id_idx").on(t.vendorId),
    index("services_category_id_idx").on(t.categoryId),
    index("services_listing_status_idx").on(t.listingStatus),
    index("services_service_area_gist_idx").using("gist", sql`${t.serviceArea}`),
    check(
      "services_booking_model_check",
      sql`${t.bookingModel} IN ('request', 'instant', 'quote')`,
    ),
    check(
      "services_listing_status_check",
      sql`${t.listingStatus} IN ('draft', 'active', 'paused', 'deleted')`,
    ),
  ],
);

export type ServiceRow = typeof services.$inferSelect;
export type NewServiceRow = typeof services.$inferInsert;

// ── products ──────────────────────────────────────────────────────────────────
export const products = pgTable(
  "products",
  {
    id: text("id").primaryKey(), // ULID
    sellerId: text("seller_id")
      .notNull()
      .references(() => users.id),
    categoryId: text("category_id")
      .notNull()
      .references(() => categories.id),
    slug: text("slug").notNull(),
    title: text("title").notNull(),
    description: text("description"),
    priceMinor: integer("price_minor").notNull(), // pence
    stock: integer("stock").notNull().default(0),
    bulkOptions: jsonb("bulk_options"), // parsed with ProductBulkOptionsSchema at repo
    images: jsonb("images"), // parsed with ProductImagesSchema at repo
    listingStatus: text("listing_status")
      .notNull()
      .default("draft")
      .$type<"draft" | "active" | "paused" | "deleted" | "flagged" | "edit_requested">(),
    // U23: generated FTS column — read-only, never in INSERT/UPDATE
    searchVector: tsvector("search_vector"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("products_slug_idx").on(t.slug),
    index("products_seller_id_idx").on(t.sellerId),
    index("products_category_id_idx").on(t.categoryId),
    index("products_listing_status_idx").on(t.listingStatus),
    check(
      "products_listing_status_check",
      sql`${t.listingStatus} IN ('draft', 'active', 'paused', 'deleted')`,
    ),
  ],
);

export type ProductRow = typeof products.$inferSelect;
export type NewProductRow = typeof products.$inferInsert;
// ─── locations ────────────────────────────────────────────────────────────────
// Operational geography (where Servyn operates: cities and service areas),
// NOT vendor service areas (those live on vendor_profiles). Expanding
// Manchester → Birmingham → London is a data change (AD-16 / AD-40).
export const locations = pgTable(
  "locations",
  {
    id: text("id").primaryKey(), // ULID
    slug: text("slug").notNull(),
    name: text("name").notNull(),
    kind: text("kind").notNull().$type<"city" | "area">(),
    parentId: text("parent_id").references((): AnyPgColumn => locations.id), // area → city
    center: geometry("center").notNull(), // PostGIS Point(4326) WKT
    active: boolean("active").notNull().default(true),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("locations_slug_idx").on(t.slug),
    index("locations_kind_idx").on(t.kind),
    index("locations_parent_id_idx").on(t.parentId),
    index("locations_center_gist_idx").using("gist", sql`${t.center}`),
    check("locations_kind_check", sql`${t.kind} IN ('city', 'area')`),
  ],
);
export type LocationRow = typeof locations.$inferSelect;
export type NewLocationRow = typeof locations.$inferInsert;
