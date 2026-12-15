import "server-only";
import { sql } from "drizzle-orm";
import type { DbExecutor } from "@servyn/db";

// ── Tab type ─────────────────────────────────────────────────────────────────

export type AnalyticsTab =
  | "vendor_supply"
  | "discovery"
  | "booking_health"
  | "trust"
  | "repeat_usage"
  | "commerce"
  | "search_performance";

export type AnalyticsRange = 7 | 30 | 90;

const VALID_TABS: readonly AnalyticsTab[] = [
  "vendor_supply",
  "discovery",
  "booking_health",
  "trust",
  "repeat_usage",
  "commerce",
  "search_performance",
];

const VALID_RANGES: readonly AnalyticsRange[] = [7, 30, 90];

export function isAnalyticsTab(value: unknown): value is AnalyticsTab {
  return typeof value === "string" && VALID_TABS.some((t) => t === value);
}

export function isAnalyticsRange(value: unknown): value is AnalyticsRange {
  return typeof value === "number" && VALID_RANGES.some((r) => r === value);
}

// ── Metric result types ───────────────────────────────────────────────────────

export interface VendorSupplyMetrics {
  totalVendors: number;
  activeVendors: number;
  profileCompletionRate: number; // 0-100
  categoryCoverage: number;
  pendingVerifications: number;
  suspendedVendors: number;
}

export interface DiscoveryMetrics {
  // DB-only
  bookingsInPeriod: number;
  searchToBookingConversionApprox: number | null; // bookings / searchEvents * 100
  // PostHog-sourced (null when PostHog not configured)
  searchEvents: number | null;
  categoryPageVisits: number | null;
  vendorProfileViews: number | null;
  aiMatchSessions: number | null;
  aiMatchConsentRate: number | null; // 0-100
}

export interface BookingHealthMetrics {
  totalBookings: number;
  completionRate: number; // 0-100
  customerCancellationRate: number; // 0-100
  vendorCancellationRate: number; // 0-100
  noShowRate: number; // 0-100
  avgResponseTimeMinutes: number | null;
  chatEngagementRate: number; // 0-100
}

export interface TrustMetrics {
  reviewSubmissionRate: number; // 0-100
  avgRating: number; // 0-5 (2dp)
  complaintsOpenedInPeriod: number;
  avgDisputeResolutionHours: number | null;
  disputesResolvedCustomer: number;
  disputesResolvedVendor: number;
  openSafetyReports: number;
}

export interface RepeatUsageMetrics {
  favouritesCreated: number;
  repeatBookingCustomers: number;
  returningCustomers: number;
  vendorAsCustomerActivity: number;
}

export interface CommerceMetrics {
  activeProductListings: number;
  ordersPlaced: number;
  bulkEnquiries: number;
  orderFulfilmentRate: number; // 0-100
  repeatPurchaseCustomers: number;
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function safeRate(numerator: number, denominator: number): number {
  if (denominator === 0) return 0;
  return Math.round((numerator / denominator) * 100);
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function firstRow(result: unknown): Record<string, unknown> {
  let rows: unknown[] = [];
  if (Array.isArray(result)) {
    rows = result;
  } else if (isRecord(result) && "rows" in result && Array.isArray(result["rows"])) {
    rows = result["rows"];
  }
  const first = rows[0];
  return isRecord(first) ? first : {};
}

function toNum(v: unknown): number {
  return Number(v ?? 0);
}

function toNumOrNull(v: unknown): number | null {
  if (v === null || v === undefined) return null;
  const n = Number(v);
  return isNaN(n) ? null : n;
}

// ── Query functions ───────────────────────────────────────────────────────────

async function getVendorSupplyMetrics(
  _range: AnalyticsRange,
  executor: DbExecutor,
): Promise<VendorSupplyMetrics> {
  const r = firstRow(
    await executor.execute(sql`
      SELECT
        (SELECT COUNT(*)::int FROM vendor_profiles) AS total_vendors,
        (SELECT COUNT(DISTINCT vp.id)::int
         FROM vendor_profiles vp
         JOIN users u ON u.id = vp.user_id
         JOIN services s ON s.vendor_id = vp.id
         WHERE s.listing_status = 'active'
           AND u.status = 'active'
        ) AS active_vendors,
        (SELECT COUNT(*)::int
         FROM vendor_profiles vp
         WHERE NULLIF(TRIM(vp.description), '') IS NOT NULL
           AND vp.service_area IS NOT NULL
           AND vp.gallery_images IS NOT NULL
           AND jsonb_array_length(vp.gallery_images) > 0
        ) AS completed_profiles,
        (SELECT COUNT(DISTINCT vp.category_id)::int
         FROM vendor_profiles vp
         JOIN services s ON s.vendor_id = vp.id
         WHERE s.listing_status = 'active'
        ) AS category_coverage,
        (SELECT COUNT(*)::int FROM verifications WHERE state = 'pending') AS pending_verifications,
        (SELECT COUNT(DISTINCT vp.id)::int
         FROM vendor_profiles vp
         JOIN users u ON u.id = vp.user_id
         WHERE u.status = 'suspended'
        ) AS suspended_vendors
    `),
  );

  const total = toNum(r["total_vendors"]);
  const completed = toNum(r["completed_profiles"]);

  return {
    totalVendors: total,
    activeVendors: toNum(r["active_vendors"]),
    profileCompletionRate: safeRate(completed, total),
    categoryCoverage: toNum(r["category_coverage"]),
    pendingVerifications: toNum(r["pending_verifications"]),
    suspendedVendors: toNum(r["suspended_vendors"]),
  };
}

async function getBookingHealthMetrics(
  range: AnalyticsRange,
  executor: DbExecutor,
): Promise<BookingHealthMetrics> {
  const r = firstRow(
    await executor.execute(sql`
      WITH period_bookings AS (
        SELECT b.id, b.status, b.vendor_id, b.customer_id,
               b.created_at
        FROM bookings b
        WHERE b.created_at >= NOW() - (${range} * INTERVAL '1 day')
      ),
      completed_with_chat AS (
        SELECT DISTINCT pb.id
        FROM period_bookings pb
        JOIN conversations c ON c.booking_id = pb.id
        WHERE pb.status = 'completed'
          AND EXISTS (SELECT 1 FROM messages m WHERE m.conversation_id = c.id)
      ),
      booking_req_acc AS (
        SELECT
          pb.id,
          MIN(CASE WHEN be.status = 'requested' THEN be.at END) AS req_at,
          MIN(CASE WHEN be.status = 'accepted' THEN be.at END) AS acc_at
        FROM period_bookings pb
        JOIN booking_events be ON be.booking_id = pb.id
        WHERE be.status IN ('requested', 'accepted')
        GROUP BY pb.id
      ),
      response_times AS (
        SELECT
          PERCENTILE_CONT(0.5) WITHIN GROUP (
            ORDER BY (acc_at - req_at) / 60000.0
          )::float AS median_response_minutes
        FROM booking_req_acc
        WHERE req_at IS NOT NULL AND acc_at IS NOT NULL AND acc_at >= req_at
      )
      SELECT
        COUNT(pb.id)::int AS total_bookings,
        COUNT(*) FILTER (WHERE pb.status = 'completed')::int AS completed,
        COUNT(*) FILTER (WHERE pb.status = 'cancelled')::int AS total_cancelled,
        COUNT(*) FILTER (WHERE pb.status = 'cancelled'
          AND EXISTS (
            SELECT 1 FROM booking_events be
            WHERE be.booking_id = pb.id AND be.status = 'cancelled'
              AND be.actor_id = pb.customer_id
          )
        )::int AS customer_cancellations,
        COUNT(*) FILTER (WHERE pb.status = 'cancelled'
          AND EXISTS (
            SELECT 1 FROM booking_events be
            JOIN vendor_profiles vp ON vp.id = pb.vendor_id
            WHERE be.booking_id = pb.id AND be.status = 'cancelled'
              AND be.actor_id = vp.user_id
          )
        )::int AS vendor_cancellations,
        COUNT(*) FILTER (WHERE pb.status IN ('disputed', 'under_review', 'refunded')
          AND EXISTS (
            SELECT 1 FROM disputes d WHERE d.booking_id = pb.id AND d.reason = 'no_show'
          )
        )::int AS no_shows,
        (SELECT median_response_minutes FROM response_times) AS avg_response_minutes,
        (SELECT COUNT(*)::int FROM completed_with_chat) AS chat_engaged,
        COUNT(*) FILTER (WHERE pb.status = 'completed')::int AS total_completed
      FROM period_bookings pb
    `),
  );

  const total = toNum(r["total_bookings"]);
  const completed = toNum(r["completed"]);
  const totalCancelled = toNum(r["total_cancelled"]);
  const noShows = toNum(r["no_shows"]);
  const chatEngaged = toNum(r["chat_engaged"]);
  const customerCancels = toNum(r["customer_cancellations"]);
  const vendorCancels = toNum(r["vendor_cancellations"]);

  return {
    totalBookings: total,
    completionRate: safeRate(completed, Math.max(0, total - totalCancelled)),
    customerCancellationRate: safeRate(customerCancels, total),
    vendorCancellationRate: safeRate(vendorCancels, total),
    noShowRate: safeRate(noShows, total),
    avgResponseTimeMinutes: toNumOrNull(r["avg_response_minutes"]),
    chatEngagementRate: safeRate(chatEngaged, completed),
  };
}

async function getTrustMetrics(
  range: AnalyticsRange,
  executor: DbExecutor,
): Promise<TrustMetrics> {
  const r = firstRow(
    await executor.execute(sql`
      WITH period_completed AS (
        SELECT id FROM bookings
        WHERE status = 'completed'
          AND updated_at >= NOW() - (${range} * INTERVAL '1 day')
      ),
      period_disputes AS (
        SELECT d.id, d.state, d.opened_at, d.resolved_at
        FROM disputes d
        WHERE d.opened_at >= NOW() - (${range} * INTERVAL '1 day')
      )
      SELECT
        (SELECT COUNT(*)::int FROM period_completed) AS completed_bookings,
        (SELECT COUNT(*)::int FROM reviews r
         JOIN period_completed pc ON pc.id = r.booking_id
         WHERE r.moderation_state = 'published'
        ) AS reviews_submitted,
        COALESCE(
          (SELECT AVG(r.rating)::float
           FROM reviews r
           WHERE r.moderation_state = 'published'
             AND r.created_at >= NOW() - (${range} * INTERVAL '1 day')
          ), 0
        ) AS avg_rating,
        (SELECT COUNT(*)::int FROM period_disputes) AS complaints_opened,
        (
          SELECT PERCENTILE_CONT(0.5) WITHIN GROUP (
            ORDER BY EXTRACT(EPOCH FROM (d.resolved_at - d.opened_at)) / 3600.0
          )::float
          FROM period_disputes d WHERE d.resolved_at IS NOT NULL
        ) AS avg_resolution_hours,
        (SELECT COUNT(*)::int FROM period_disputes WHERE state = 'resolved_customer') AS resolved_customer,
        (SELECT COUNT(*)::int FROM period_disputes WHERE state = 'resolved_vendor') AS resolved_vendor,
        (SELECT COUNT(*)::int FROM safeguarding_reports WHERE state IN ('open', 'under_review')) AS open_safety
    `),
  );

  const completedBookings = toNum(r["completed_bookings"]);
  const reviewsSubmitted = toNum(r["reviews_submitted"]);

  return {
    reviewSubmissionRate: safeRate(reviewsSubmitted, completedBookings),
    avgRating: Math.round(toNum(r["avg_rating"]) * 100) / 100,
    complaintsOpenedInPeriod: toNum(r["complaints_opened"]),
    avgDisputeResolutionHours: toNumOrNull(r["avg_resolution_hours"]),
    disputesResolvedCustomer: toNum(r["resolved_customer"]),
    disputesResolvedVendor: toNum(r["resolved_vendor"]),
    openSafetyReports: toNum(r["open_safety"]),
  };
}

async function getRepeatUsageMetrics(
  range: AnalyticsRange,
  executor: DbExecutor,
): Promise<RepeatUsageMetrics> {
  const r = firstRow(
    await executor.execute(sql`
      WITH period_bookings AS (
        SELECT customer_id FROM bookings
        WHERE created_at >= NOW() - (${range} * INTERVAL '1 day')
      ),
      prior_customers AS (
        SELECT DISTINCT customer_id FROM bookings
        WHERE created_at < NOW() - (${range} * INTERVAL '1 day')
      )
      SELECT
        (SELECT COUNT(*)::int FROM favourites
         WHERE created_at >= NOW() - (${range} * INTERVAL '1 day')) AS favourites_created,
        (SELECT COUNT(*)::int FROM (
          SELECT customer_id FROM period_bookings
          GROUP BY customer_id HAVING COUNT(*) >= 2
        ) t) AS repeat_booking_customers,
        (SELECT COUNT(*)::int FROM (
          SELECT DISTINCT pb.customer_id FROM period_bookings pb
          JOIN prior_customers pc ON pc.customer_id = pb.customer_id
        ) t) AS returning_customers,
        (SELECT COUNT(DISTINCT vp.user_id)::int
         FROM vendor_profiles vp
         JOIN bookings b ON b.customer_id = vp.user_id
         WHERE b.created_at >= NOW() - (${range} * INTERVAL '1 day')
        ) AS vendor_as_customer
    `),
  );

  return {
    favouritesCreated: toNum(r["favourites_created"]),
    repeatBookingCustomers: toNum(r["repeat_booking_customers"]),
    returningCustomers: toNum(r["returning_customers"]),
    vendorAsCustomerActivity: toNum(r["vendor_as_customer"]),
  };
}

async function getCommerceMetrics(
  range: AnalyticsRange,
  executor: DbExecutor,
): Promise<CommerceMetrics> {
  const r = firstRow(
    await executor.execute(sql`
      WITH period_orders AS (
        SELECT id, customer_id, status FROM orders
        WHERE created_at >= NOW() - (${range} * INTERVAL '1 day')
      )
      SELECT
        (SELECT COUNT(*)::int FROM products p
         JOIN vendor_profiles vp ON vp.user_id = p.seller_id
         WHERE p.listing_status = 'active'
        ) AS active_product_listings,
        (SELECT COUNT(*)::int FROM period_orders) AS orders_placed,
        (SELECT COUNT(*)::int FROM bulk_enquiries
         WHERE created_at >= NOW() - (${range} * INTERVAL '1 day')) AS bulk_enquiries,
        (SELECT COUNT(*)::int FROM period_orders WHERE status IN ('delivered', 'completed')) AS fulfilled_orders,
        (SELECT COUNT(*)::int FROM (
          SELECT customer_id FROM period_orders
          GROUP BY customer_id HAVING COUNT(*) >= 2
        ) t) AS repeat_purchase_customers
    `),
  );

  const ordersPlaced = toNum(r["orders_placed"]);
  const fulfilledOrders = toNum(r["fulfilled_orders"]);

  return {
    activeProductListings: toNum(r["active_product_listings"]),
    ordersPlaced,
    bulkEnquiries: toNum(r["bulk_enquiries"]),
    orderFulfilmentRate: safeRate(fulfilledOrders, ordersPlaced),
    repeatPurchaseCustomers: toNum(r["repeat_purchase_customers"]),
  };
}

async function getDiscoveryMetrics(
  range: AnalyticsRange,
  executor: DbExecutor,
): Promise<DiscoveryMetrics> {
  const r = firstRow(
    await executor.execute(sql`
      SELECT COUNT(*)::int AS bookings_in_period
      FROM bookings
      WHERE created_at >= NOW() - (${range} * INTERVAL '1 day')
    `),
  );

  return {
    bookingsInPeriod: toNum(r["bookings_in_period"]),
    searchToBookingConversionApprox: null, // filled in after PostHog merge in page/export layer
    searchEvents: null,
    categoryPageVisits: null,
    vendorProfileViews: null,
    aiMatchSessions: null,
    aiMatchConsentRate: null,
  };
}

// ── Main exported function ────────────────────────────────────────────────────

export type AnalyticsMetrics =
  | { tab: "vendor_supply"; data: VendorSupplyMetrics }
  | { tab: "discovery"; data: DiscoveryMetrics }
  | { tab: "booking_health"; data: BookingHealthMetrics }
  | { tab: "trust"; data: TrustMetrics }
  | { tab: "repeat_usage"; data: RepeatUsageMetrics }
  | { tab: "commerce"; data: CommerceMetrics }
  | { tab: "search_performance"; data: null };

/**
 * Runs DB-side analytics for the given tab + range.
 * PostHog and Search Console metrics are fetched separately in the web app layer.
 * Returns `null` for the search_performance tab (all data comes from Google API).
 */
export async function getAnalyticsMetrics(
  tab: AnalyticsTab,
  range: AnalyticsRange,
  executor: DbExecutor,
): Promise<AnalyticsMetrics> {
  if (!isAnalyticsRange(range)) {
    throw new Error("Invalid analytics range");
  }

  switch (tab) {
    case "vendor_supply":
      return { tab, data: await getVendorSupplyMetrics(range, executor) };
    case "booking_health":
      return { tab, data: await getBookingHealthMetrics(range, executor) };
    case "trust":
      return { tab, data: await getTrustMetrics(range, executor) };
    case "repeat_usage":
      return { tab, data: await getRepeatUsageMetrics(range, executor) };
    case "commerce":
      return { tab, data: await getCommerceMetrics(range, executor) };
    case "discovery":
      return { tab, data: await getDiscoveryMetrics(range, executor) };
    case "search_performance":
      return { tab, data: null };
  }
}
