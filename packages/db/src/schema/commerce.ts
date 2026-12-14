import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { users } from "./identity";
import { products } from "./catalog";

// ── cart_items ─────────────────────────────────────────────────────────────────
export const cartItems = pgTable(
  "cart_items",
  {
    id: text("id").primaryKey(), // ULID
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    productId: text("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    qty: integer("qty").notNull(),
    unitPriceMinor: integer("unit_price_minor").notNull(), // pence, snapshotted at add time
    isBulk: boolean("is_bulk").notNull().default(false),
    snapshot: jsonb("snapshot").notNull().default({}), // CartItemSnapshot
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("cart_items_user_id_idx").on(t.userId),
    uniqueIndex("cart_items_user_product_mode_idx").on(t.userId, t.productId, t.isBulk),
    check("cart_items_qty_check", sql`${t.qty} > 0`),
  ],
);

export type CartItemRow = typeof cartItems.$inferSelect;
export type NewCartItemRow = typeof cartItems.$inferInsert;

// ── addresses ─────────────────────────────────────────────────────────────────
export const addresses = pgTable(
  "addresses",
  {
    id: text("id").primaryKey(), // ULID
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    fullName: text("full_name").notNull(),
    line1: text("line1").notNull(),
    line2: text("line2"),
    city: text("city").notNull(),
    postcode: text("postcode").notNull(),
    country: text("country").notNull().default("GB"),
    phone: text("phone"),
    isDefault: boolean("is_default").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("addresses_user_id_idx").on(t.userId)],
);

export type AddressRow = typeof addresses.$inferSelect;
export type NewAddressRow = typeof addresses.$inferInsert;

// ── orders ────────────────────────────────────────────────────────────────────
export const orders = pgTable(
  "orders",
  {
    id: text("id").primaryKey(), // ULID
    customerId: text("customer_id")
      .notNull()
      .references(() => users.id),
    sellerId: text("seller_id")
      .notNull()
      .references(() => users.id),
    status: text("status")
      .notNull()
      .default("pending")
      .$type<
        | "pending"
        | "confirmed"
        | "processing"
        | "shipped"
        | "delivered"
        | "completed"
        | "cancelled"
        | "refunded"
      >(),
    totalMinor: integer("total_minor").notNull(), // pence
    delivery: jsonb("delivery").notNull(), // parsed with DeliveryDetailsSchema at repo
    paymentId: text("payment_id"), // FK at app layer
    paymentIntentId: text("payment_intent_id"), // Stripe PI id for order payments
    trackingCarrier: text("tracking_carrier"),
    trackingNumber: text("tracking_number"),
    returnRequestedAt: timestamp("return_requested_at", { withTimezone: true }),
    returnReason: text("return_reason"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("orders_customer_id_idx").on(t.customerId),
    index("orders_seller_id_idx").on(t.sellerId),
    index("orders_status_idx").on(t.status),
    index("orders_seller_status_idx").on(t.sellerId, t.status),
    index("orders_payment_id_idx").on(t.paymentId),
    check(
      "orders_status_check",
      sql`${t.status} IN ('pending', 'confirmed', 'processing', 'shipped', 'delivered', 'completed', 'cancelled', 'refunded')`,
    ),
  ],
);

export type OrderRow = typeof orders.$inferSelect;
export type NewOrderRow = typeof orders.$inferInsert;

// ── order_items ───────────────────────────────────────────────────────────────
export const orderItems = pgTable(
  "order_items",
  {
    id: text("id").primaryKey(), // ULID
    orderId: text("order_id")
      .notNull()
      .references(() => orders.id),
    productId: text("product_id")
      .notNull()
      .references(() => products.id),
    qty: integer("qty").notNull(),
    unitPriceMinor: integer("unit_price_minor").notNull(), // pence at time of order
    isBulk: boolean("is_bulk").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("order_items_order_id_idx").on(t.orderId)],
);

export type OrderItemRow = typeof orderItems.$inferSelect;
export type NewOrderItemRow = typeof orderItems.$inferInsert;

// ── bulk_enquiries ────────────────────────────────────────────────────────────
export const bulkEnquiries = pgTable(
  "bulk_enquiries",
  {
    id: text("id").primaryKey(), // ULID
    customerId: text("customer_id")
      .notNull()
      .references(() => users.id),
    sellerId: text("seller_id")
      .notNull()
      .references(() => users.id),
    productId: text("product_id")
      .notNull()
      .references(() => products.id),
    state: text("state")
      .notNull()
      .default("enquired")
      .$type<"enquired" | "quoted" | "converted" | "declined">(),
    request: jsonb("request").notNull(), // parsed with BulkEnquiryRequestSchema at repo
    quoteLines: jsonb("quote_lines"), // parsed with BulkQuoteLinesSchema at repo
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("bulk_enquiries_customer_id_idx").on(t.customerId),
    index("bulk_enquiries_seller_id_idx").on(t.sellerId),
    check(
      "bulk_enquiries_state_check",
      sql`${t.state} IN ('enquired', 'quoted', 'converted', 'declined')`,
    ),
  ],
);

export type BulkEnquiryRow = typeof bulkEnquiries.$inferSelect;
export type NewBulkEnquiryRow = typeof bulkEnquiries.$inferInsert;
// ─── product_stock_alerts ─────────────────────────────────────────────────────
// U24: back-in-stock email capture. One alert per (product, email) —
// the unique index is on (product_id, lower(email)).
export const productStockAlerts = pgTable(
  "product_stock_alerts",
  {
    id: text("id").primaryKey(), // ULID
    productId: text("product_id")
      .notNull()
      .references(() => products.id),
    email: text("email").notNull(), // stored lower-cased at the repository layer
    userId: text("user_id").references(() => users.id),
    notifiedAt: timestamp("notified_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("product_stock_alerts_product_idx").on(t.productId),
    index("product_stock_alerts_notified_idx").on(t.notifiedAt),
    uniqueIndex("product_stock_alerts_product_email_idx").on(
      t.productId,
      sql`lower(${t.email})`,
    ),
  ],
);
export type ProductStockAlertRow = typeof productStockAlerts.$inferSelect;
export type NewProductStockAlertRow = typeof productStockAlerts.$inferInsert;
