import { describe, it, expect, vi } from "vitest";
import {
  getAnalyticsMetrics,
  isAnalyticsTab,
  isAnalyticsRange,
  type AnalyticsTab,
  type AnalyticsRange,
} from "./analytics";
import type { DbExecutor } from "@servyn/db";

/**
 * Extracts raw SQL text from a Drizzle `sql` tagged template object for query-shape assertions.
 */
function extractSqlText(query: unknown): string {
  if (typeof query === "string") return query;
  if (typeof query !== "object" || query === null) return "";
  if ("queryChunks" in query && Array.isArray((query as { queryChunks: unknown[] }).queryChunks)) {
    return (query as { queryChunks: unknown[] }).queryChunks
      .map((chunk) => {
        if (typeof chunk === "string") return chunk;
        if (typeof chunk === "object" && chunk !== null && "value" in chunk) {
          const val = chunk.value;
          return Array.isArray(val) ? val.join("") : String(val);
        }
        return extractSqlText(chunk);
      })
      .join(" ");
  }
  return "";
}

/**
 * Each tab's DB function calls executor.execute() exactly once.
 * We provide a fixed row to return for that single call.
 */
function makeExecutorWithRow(row: Record<string, unknown>): DbExecutor {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const execute = vi.fn((): Promise<any> => Promise.resolve([row]));
  return { execute, transaction: vi.fn(), query: {} as DbExecutor["query"] } as unknown as DbExecutor;
}

describe("getAnalyticsMetrics", () => {
  describe("vendor_supply tab", () => {
    it("returns correctly shaped VendorSupplyMetrics", async () => {
      const executor = makeExecutorWithRow({
        total_vendors: 42,
        active_vendors: 30,
        completed_profiles: 35,
        category_coverage: 8,
        pending_verifications: 3,
        suspended_vendors: 1,
      });

      const result = await getAnalyticsMetrics("vendor_supply", 30, executor);
      expect(result.tab).toBe("vendor_supply");
      if (result.tab !== "vendor_supply") return;
      expect(result.data.totalVendors).toBe(42);
      expect(result.data.activeVendors).toBe(30);
      expect(result.data.categoryCoverage).toBe(8);
      expect(result.data.pendingVerifications).toBe(3);
      expect(result.data.suspendedVendors).toBe(1);
    });

    it("computes profileCompletionRate as percentage", async () => {
      const executor = makeExecutorWithRow({
        total_vendors: 10,
        active_vendors: 8,
        completed_profiles: 7,
        category_coverage: 4,
        pending_verifications: 0,
        suspended_vendors: 0,
      });

      const result = await getAnalyticsMetrics("vendor_supply", 30, executor);
      if (result.tab !== "vendor_supply") return;
      expect(result.data.profileCompletionRate).toBe(70); // 7/10*100
    });

    it("returns 0 profileCompletionRate when totalVendors is 0", async () => {
      const executor = makeExecutorWithRow({
        total_vendors: 0,
        active_vendors: 0,
        completed_profiles: 0,
        category_coverage: 0,
        pending_verifications: 0,
        suspended_vendors: 0,
      });

      const result = await getAnalyticsMetrics("vendor_supply", 30, executor);
      if (result.tab !== "vendor_supply") return;
      expect(result.data.profileCompletionRate).toBe(0);
    });
  });

  describe("booking_health tab", () => {
    it("returns correctly shaped BookingHealthMetrics", async () => {
      const executor = makeExecutorWithRow({
        total_bookings: 50,
        completed: 40,
        total_cancelled: 7,
        customer_cancellations: 5,
        vendor_cancellations: 2,
        no_shows: 1,
        avg_response_minutes: 15,
        chat_engaged: 30,
        total_completed: 40,
      });

      const result = await getAnalyticsMetrics("booking_health", 30, executor);
      expect(result.tab).toBe("booking_health");
      if (result.tab !== "booking_health") return;
      expect(result.data.totalBookings).toBe(50);
      expect(result.data.completionRate).toBe(93); // 40 / (50 - 7) * 100
      expect(result.data.customerCancellationRate).toBe(10); // 5/50*100
      expect(result.data.vendorCancellationRate).toBe(4); // 2/50*100
      expect(result.data.avgResponseTimeMinutes).toBe(15);
    });

    it("returns null avgResponseTimeMinutes when SQL returns null", async () => {
      const executor = makeExecutorWithRow({
        total_bookings: 10,
        completed: 8,
        total_cancelled: 1,
        customer_cancellations: 1,
        vendor_cancellations: 0,
        no_shows: 0,
        avg_response_minutes: null,
        chat_engaged: 5,
        total_completed: 8,
      });

      const result = await getAnalyticsMetrics("booking_health", 30, executor);
      if (result.tab !== "booking_health") return;
      expect(result.data.avgResponseTimeMinutes).toBeNull();
    });
  });

  describe("trust tab", () => {
    it("returns correctly shaped TrustMetrics", async () => {
      const executor = makeExecutorWithRow({
        completed_bookings: 20,
        reviews_submitted: 12,
        avg_rating: 4.5,
        complaints_opened: 2,
        avg_resolution_hours: 6,
        resolved_customer: 1,
        resolved_vendor: 1,
        open_safety: 0,
      });

      const result = await getAnalyticsMetrics("trust", 30, executor);
      expect(result.tab).toBe("trust");
      if (result.tab !== "trust") return;
      expect(result.data.reviewSubmissionRate).toBe(60); // 12/20*100
      expect(result.data.avgRating).toBe(4.5);
      expect(result.data.complaintsOpenedInPeriod).toBe(2);
      expect(result.data.avgDisputeResolutionHours).toBe(6);
    });

    it("returns null avgDisputeResolutionHours when no resolved disputes", async () => {
      const executor = makeExecutorWithRow({
        completed_bookings: 10,
        reviews_submitted: 5,
        avg_rating: 4.0,
        complaints_opened: 0,
        avg_resolution_hours: null,
        resolved_customer: 0,
        resolved_vendor: 0,
        open_safety: 0,
      });

      const result = await getAnalyticsMetrics("trust", 30, executor);
      if (result.tab !== "trust") return;
      expect(result.data.avgDisputeResolutionHours).toBeNull();
    });
  });

  describe("repeat_usage tab", () => {
    it("returns correctly shaped RepeatUsageMetrics", async () => {
      const executor = makeExecutorWithRow({
        favourites_created: 5,
        repeat_booking_customers: 3,
        returning_customers: 7,
        vendor_as_customer: 2,
      });

      const result = await getAnalyticsMetrics("repeat_usage", 30, executor);
      expect(result.tab).toBe("repeat_usage");
      if (result.tab !== "repeat_usage") return;
      expect(result.data.favouritesCreated).toBe(5);
      expect(result.data.repeatBookingCustomers).toBe(3);
      expect(result.data.returningCustomers).toBe(7);
      expect(result.data.vendorAsCustomerActivity).toBe(2);
    });
  });

  describe("commerce tab", () => {
    it("returns correctly shaped CommerceMetrics", async () => {
      const executor = makeExecutorWithRow({
        active_product_listings: 100,
        orders_placed: 20,
        bulk_enquiries: 5,
        fulfilled_orders: 15,
        repeat_purchase_customers: 4,
      });

      const result = await getAnalyticsMetrics("commerce", 30, executor);
      expect(result.tab).toBe("commerce");
      if (result.tab !== "commerce") return;
      expect(result.data.activeProductListings).toBe(100);
      expect(result.data.ordersPlaced).toBe(20);
      expect(result.data.orderFulfilmentRate).toBe(75); // 15/20*100
      expect(result.data.repeatPurchaseCustomers).toBe(4);
    });

    it("returns 0 orderFulfilmentRate when no orders placed", async () => {
      const executor = makeExecutorWithRow({
        active_product_listings: 0,
        orders_placed: 0,
        bulk_enquiries: 0,
        fulfilled_orders: 0,
        repeat_purchase_customers: 0,
      });

      const result = await getAnalyticsMetrics("commerce", 30, executor);
      if (result.tab !== "commerce") return;
      expect(result.data.orderFulfilmentRate).toBe(0);
    });
  });

  describe("search_performance tab", () => {
    it("returns null data for search_performance (GSC-only)", async () => {
      const executor = makeExecutorWithRow({});
      const result = await getAnalyticsMetrics("search_performance", 30, executor);
      expect(result.tab).toBe("search_performance");
      expect(result.data).toBeNull();
    });
  });

  describe("discovery tab", () => {
    it("returns discovery metrics with bookingsInPeriod and null PostHog fields", async () => {
      const executor = makeExecutorWithRow({ bookings_in_period: 14 });
      const result = await getAnalyticsMetrics("discovery", 30, executor);
      expect(result.tab).toBe("discovery");
      if (result.tab !== "discovery") return;
      expect(result.data.bookingsInPeriod).toBe(14);
      expect(result.data.searchToBookingConversionApprox).toBeNull();
      expect(result.data.searchEvents).toBeNull();
      expect(result.data.categoryPageVisits).toBeNull();
      expect(result.data.aiMatchConsentRate).toBeNull();
    });
  });

  describe("SQL schema & formula guards", () => {
    it("uses correct joins, statuses, and median calculations across tabs", async () => {
      const queries: Record<string, string> = {};
      for (const tab of [
        "vendor_supply",
        "booking_health",
        "trust",
        "commerce",
      ] as const) {
        const execute = vi.fn((q: unknown) => {
          queries[tab] = extractSqlText(q);
          return Promise.resolve([{}]);
        });
        const executor = {
          execute,
          transaction: vi.fn(),
          query: {} as DbExecutor["query"],
        } as unknown as DbExecutor;
        await getAnalyticsMetrics(tab, 30, executor);
      }

      expect(queries["vendor_supply"]).toContain("gallery_images");
      expect(queries["vendor_supply"]).toContain("JOIN users u ON u.id = vp.user_id");
      expect(queries["booking_health"]).toContain("be.actor_id = vp.user_id");
      expect(queries["booking_health"]).toContain("FROM messages m WHERE m.conversation_id = c.id");
      expect(queries["booking_health"]).toContain("PERCENTILE_CONT(0.5)");
      expect(queries["trust"]).toContain("PERCENTILE_CONT(0.5)");
      expect(queries["commerce"]).toContain("vp.user_id = p.seller_id");
      expect(queries["commerce"]).toContain("('delivered', 'completed')");
    });

    it("validates tabs and ranges via runtime type guards", () => {
      expect(isAnalyticsTab("vendor_supply")).toBe(true);
      expect(isAnalyticsTab("invalid")).toBe(false);
      expect(isAnalyticsRange(30)).toBe(true);
      expect(isAnalyticsRange(14)).toBe(false);
    });
  });

  describe("range param", () => {
    const TABS: AnalyticsTab[] = [
      "vendor_supply",
      "booking_health",
      "trust",
      "repeat_usage",
      "commerce",
    ];
    const RANGES: AnalyticsRange[] = [7, 30, 90];

    for (const tab of TABS) {
      for (const range of RANGES) {
        it(`resolves without throwing for tab=${tab} range=${range}`, async () => {
          const executor = makeExecutorWithRow({
            // provide all columns that any tab might read
            total_vendors: 1,
            active_vendors: 1,
            completed_profiles: 1,
            category_coverage: 1,
            pending_verifications: 0,
            suspended_vendors: 0,
            total_bookings: 1,
            completed: 1,
            customer_cancellations: 0,
            vendor_cancellations: 0,
            no_shows: 0,
            avg_response_minutes: null,
            chat_engaged: 0,
            total_completed: 1,
            favourites_created: 0,
            repeat_booking_customers: 0,
            returning_customers: 0,
            vendor_as_customer: 0,
            completed_bookings: 1,
            reviews_submitted: 0,
            avg_rating: 0,
            complaints_opened: 0,
            avg_resolution_hours: null,
            resolved_customer: 0,
            resolved_vendor: 0,
            open_safety: 0,
            active_product_listings: 0,
            orders_placed: 0,
            bulk_enquiries: 0,
            fulfilled_orders: 0,
            repeat_purchase_customers: 0,
          });
          await expect(getAnalyticsMetrics(tab, range, executor)).resolves.toBeDefined();
        });
      }
    }
  });
});
