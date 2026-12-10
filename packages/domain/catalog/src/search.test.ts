import { inspect } from "node:util";
import { describe, it, expect, vi } from "vitest";
import type { DbExecutor } from "@servyn/db";
import { ServiceSearchParamsSchema } from "@servyn/shared";

// Mock server-only guard
vi.mock("server-only", () => ({}));

// We test the query construction by spying on the db executor.
// The simplest approach: a minimal spy that records what was called.
// Since Drizzle uses chained builder objects, we capture the final
// .where() / .orderBy() / .limit() / .offset() arguments via a
// spy on the executor itself and test observable behaviour via
// the returned shape.

describe("searchServices — basic query construction", () => {
  // Lazy import so mocks resolve first
  it("returns empty results when db returns no rows", async () => {
    const { searchServices } = await import("./search");

    const mockDb = buildMockDb([], 0);
    const result = await searchServices(mockDb, { page: 1, limit: 20 }, null);

    expect(result.results).toHaveLength(0);
    expect(result.total).toBe(0);
  });

  it("returns mapped DTOs when db returns rows", async () => {
    const { searchServices } = await import("./search");

    const rows = [
      {
        serviceId: "svc_1",
        serviceTitle: "Box Braids",
        serviceDescription: "Long box braids",
        priceMinor: 8000,
        durationMinutes: 180,
        categoryId: "cat_1",
        vendorSlug: "amara-hair",
        vendorName: "Amara Hair Studio",
        ratingAvgStored: 450,
        ratingCount: 12,
        verificationStatus: "verified" as const,
        serviceArea: null,
        vendorLat: 53.44,
        vendorLng: -2.23,
        tsRank: null,
      },
    ];

    const mockDb = buildMockDb(rows, 1);
    const result = await searchServices(mockDb, { page: 1, limit: 20 }, null);

    expect(result.total).toBe(1);
    expect(result.results).toHaveLength(1);
    const dto = result.results[0]!;
    expect(dto.serviceId).toBe("svc_1");
    expect(dto.serviceTitle).toBe("Box Braids");
    expect(dto.priceMinor).toBe(8000);
    expect(dto.ratingAvg).toBeCloseTo(4.5);
    expect(dto.verificationStatus).toBe("verified");
    // Coordinates should be coarsened to 2 dp
    expect(dto.lat).toBe(53.44);
    expect(dto.lng).toBe(-2.23);
  });

  it("coarsens coordinates to 2 decimal places", async () => {
    const { searchServices } = await import("./search");

    const rows = [makeRow({ vendorLat: 53.447812345, vendorLng: -2.238567 })];
    const mockDb = buildMockDb(rows, 1);
    const result = await searchServices(mockDb, { page: 1, limit: 20 }, null);

    expect(result.results[0]!.lat).toBe(53.45);
    expect(result.results[0]!.lng).toBe(-2.24);
  });

  it("sets ratingAvg to null when stored value is 0", async () => {
    const { searchServices } = await import("./search");

    const rows = [makeRow({ ratingAvgStored: 0 })];
    const mockDb = buildMockDb(rows, 1);
    const result = await searchServices(mockDb, { page: 1, limit: 20 }, null);

    expect(result.results[0]!.ratingAvg).toBeNull();
  });

  it("respects page and limit for offset calculation", async () => {
    const { searchServices } = await import("./search");

    const mockDb = buildMockDb([], 0);
    await expect(searchServices(mockDb, { page: 3, limit: 10 }, null)).resolves.toBeDefined();
    expect(mockDb.captured.limits).toContain(10);
    expect(mockDb.captured.offsets).toContain(20);
  });

  it("handles geoPoint param and emits where predicate", async () => {
    const { searchServices } = await import("./search");

    const mockDb = buildMockDb([], 0);
    await expect(
      searchServices(mockDb, { page: 1, limit: 20 }, { lat: 53.4808, lng: -2.2426 }),
    ).resolves.toBeDefined();
    expect(mockDb.captured.wheres.length).toBeGreaterThanOrEqual(2);
  });

  it("handles FTS q, category, maxPrice, verifiedOnly, minRating, and sort variants", async () => {
    const { searchServices } = await import("./search");

    for (const sortBy of ["relevance", "rating", "price_asc", "price_desc"] as const) {
      const mockDb = buildMockDb([makeRow({ tsRank: 0.75 })], 1);
      const res = await searchServices(
        mockDb,
        {
          q: "braids",
          category: "hair-beauty",
          maxPrice: 5000,
          verifiedOnly: true,
          minRating: 4.5,
          sortBy,
          page: 1,
          limit: 20,
        },
        null,
      );
      expect(res.total).toBe(1);
      expect(res.results).toHaveLength(1);
      expect(res.results[0]!.tsRank).toBe(0.75);
      expect(mockDb.captured.wheres.length).toBeGreaterThanOrEqual(2);
      expect(mockDb.captured.orderBys).toHaveLength(1);
    }
  });

  it("applies the availableThisWeek heuristic SQL filter when availableThisWeek is true", async () => {
    const { searchServices } = await import("./search");

    const dbWithFilter = buildMockDb([makeRow()], 1);
    const res = await searchServices(
      dbWithFilter,
      { availableThisWeek: true, page: 1, limit: 20 },
      null,
    );
    expect(res.total).toBe(1);
    expect(dbWithFilter.captured.wheres.length).toBeGreaterThanOrEqual(2);

    // Confirm the captured WHERE AST contains the availability_rules / availability_exceptions heuristic
    const serialized = inspect(dbWithFilter.captured.wheres, { depth: 8 });
    expect(serialized).toContain("day_date");

    const dbWithoutFilter = buildMockDb([makeRow()], 1);
    await searchServices(
      dbWithoutFilter,
      { availableThisWeek: false, page: 1, limit: 20 },
      null,
    );
    const serializedWithout = inspect(dbWithoutFilter.captured.wheres, { depth: 8 });
    expect(serializedWithout).not.toContain("day_date");
  });
});

describe("ServiceSearchParamsSchema", () => {
  it("parses boolean query params accurately and treats empty strings as omitted", () => {
    expect(ServiceSearchParamsSchema.parse({ verifiedOnly: "false" }).verifiedOnly).toBe(false);
    expect(ServiceSearchParamsSchema.parse({ verifiedOnly: "true" }).verifiedOnly).toBe(true);
    expect(ServiceSearchParamsSchema.parse({ verifiedOnly: "" }).verifiedOnly).toBeUndefined();
    const emptyNumerics = ServiceSearchParamsSchema.parse({ maxPrice: "", page: "", limit: "" });
    expect(emptyNumerics.maxPrice).toBeUndefined();
    expect(emptyNumerics.page).toBe(1);
    expect(emptyNumerics.limit).toBe(20);
  });
});

// ── Helpers ───────────────────────────────────────────────────────────────────

type FakeRow = {
  serviceId: string;
  serviceTitle: string;
  serviceDescription: string | null;
  priceMinor: number;
  durationMinutes: number;
  categoryId: string;
  vendorSlug: string;
  vendorName: string;
  ratingAvgStored: number;
  ratingCount: number;
  verificationStatus: "unverified" | "pending" | "verified" | "rejected";
  serviceArea: string | null;
  vendorLat: number | null;
  vendorLng: number | null;
  tsRank: number | null;
};

function makeRow(overrides: Partial<FakeRow> = {}): FakeRow {
  return {
    serviceId: "svc_1",
    serviceTitle: "Test Service",
    serviceDescription: null,
    priceMinor: 5000,
    durationMinutes: 60,
    categoryId: "cat_1",
    vendorSlug: "test-vendor",
    vendorName: "Test Vendor",
    ratingAvgStored: 0,
    ratingCount: 0,
    verificationStatus: "unverified",
    serviceArea: null,
    vendorLat: null,
    vendorLng: null,
    tsRank: null,
    ...overrides,
  };
}

/**
 * Builds a minimal mock DbExecutor that returns the given rows and count.
 * Uses a Proxy to handle Drizzle's chained query builder pattern.
 */
function buildMockDb(
  rows: FakeRow[],
  total: number,
): DbExecutor & {
  captured: {
    wheres: unknown[];
    orderBys: unknown[];
    limits: unknown[];
    offsets: unknown[];
  };
} {
  let callCount = 0;
  const captured = {
    wheres: [] as unknown[],
    orderBys: [] as unknown[],
    limits: [] as unknown[],
    offsets: [] as unknown[],
  };

  function makeBuilder(resolveValue: unknown): unknown {
    const handler: ProxyHandler<object> = {
      get(_target, prop) {
        if (prop === "then") {
          return (resolve: (v: unknown) => void) => resolve(resolveValue);
        }
        return (arg: unknown) => {
          if (prop === "where") captured.wheres.push(arg);
          if (prop === "orderBy") captured.orderBys.push(arg);
          if (prop === "limit") captured.limits.push(arg);
          if (prop === "offset") captured.offsets.push(arg);
          return makeBuilder(resolveValue);
        };
      },
    };
    return new Proxy({}, handler);
  }

  const mockDb = {
    captured,
    select: vi.fn(() => {
      callCount++;
      if (callCount === 2) {
        return makeBuilder([{ total }]);
      }
      if (callCount >= 3) {
        return makeBuilder([{ id: "cat_1", slug: "hair-beauty", name: "Hair & Beauty" }]);
      }
      return makeBuilder(rows);
    }),
  };

  return mockDb as unknown as DbExecutor & { captured: typeof captured };
}
