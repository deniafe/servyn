import { describe, it, expect, vi, beforeEach } from "vitest";
import { createFavouritesRepository } from "./favourites-repository";
import type { DbExecutor } from "@servyn/db";
import { asUserId, asVendorId } from "@servyn/core";

// ── Minimal DB stub ───────────────────────────────────────────────────────────

type Chainable = {
  returning: ReturnType<typeof vi.fn>;
  where: ReturnType<typeof vi.fn>;
  limit: ReturnType<typeof vi.fn>;
  orderBy: ReturnType<typeof vi.fn>;
  from: ReturnType<typeof vi.fn>;
  innerJoin: ReturnType<typeof vi.fn>;
};

/**
 * Build a query chain where every step returns itself.
 * The terminal steps (`orderBy` for select chains, `limit` for id-only selects)
 * resolve to `resolveWith` when awaited.
 */
function makeChain(resolveWith: unknown): Chainable {
  const chain = {} as Chainable;
  const self = (): Chainable => chain;
  chain.returning = vi.fn(self);
  chain.where = vi.fn(self);
  chain.from = vi.fn(self);
  chain.innerJoin = vi.fn(self);
  // orderBy is the terminal step in listFavourites (newest-first)
  chain.orderBy = vi.fn(() => Promise.resolve(resolveWith));
  // limit is the terminal step in isFavourited / addFavourite re-read
  chain.limit = vi.fn(() => Promise.resolve(resolveWith));
  return chain;
}

const CUSTOMER_ID = asUserId("01HAAAA0000000000000000001");
const VENDOR_ID = asVendorId("01HBBBB0000000000000000002");

/** Stub favourite row — customerId / vendorId stored as plain strings in the DB layer */
const stubFavouriteRow = {
  id: "01HFAV000000000000000001",
  customerId: String(CUSTOMER_ID),
  vendorId: String(VENDOR_ID),
  createdAt: new Date("2024-01-01T10:00:00Z"),
};

// ── Tests ─────────────────────────────────────────────────────────────────────

describe("createFavouritesRepository", () => {
  let db: ReturnType<typeof buildStubDb>;

  function buildStubDb() {
    return {
      insert: vi.fn(),
      delete: vi.fn(),
      select: vi.fn(),
    };
  }

  beforeEach(() => {
    db = buildStubDb();
  });

  // ── addFavourite ────────────────────────────────────────────────────────────

  describe("addFavourite", () => {
    it("returns the inserted row when the insert succeeds", async () => {
      const insertChain = {
        values: vi.fn(),
        onConflictDoNothing: vi.fn(),
        returning: vi.fn().mockResolvedValue([stubFavouriteRow]),
      };
      insertChain.values.mockReturnValue(insertChain);
      insertChain.onConflictDoNothing.mockReturnValue(insertChain);
      db.insert.mockReturnValue(insertChain);

      const repo = createFavouritesRepository(db as unknown as DbExecutor);
      const result = await repo.addFavourite(CUSTOMER_ID, VENDOR_ID);

      expect(result.customerId).toBe(CUSTOMER_ID);
      expect(result.vendorId).toBe(VENDOR_ID);
    });

    it("re-reads the existing row when ON CONFLICT DO NOTHING returns empty (duplicate)", async () => {
      const insertChain = {
        values: vi.fn(),
        onConflictDoNothing: vi.fn(),
        returning: vi.fn().mockResolvedValue([]),
      };
      insertChain.values.mockReturnValue(insertChain);
      insertChain.onConflictDoNothing.mockReturnValue(insertChain);
      db.insert.mockReturnValue(insertChain);

      // The fallback SELECT returns the existing row
      const selectChain = makeChain([stubFavouriteRow]);
      db.select.mockReturnValue(selectChain);

      const repo = createFavouritesRepository(db as unknown as DbExecutor);
      const result = await repo.addFavourite(CUSTOMER_ID, VENDOR_ID);

      expect(result.customerId).toBe(CUSTOMER_ID);
      expect(result.vendorId).toBe(VENDOR_ID);
      expect(db.select).toHaveBeenCalledOnce();
    });
  });

  // ── removeFavourite ─────────────────────────────────────────────────────────

  describe("removeFavourite", () => {
    it("calls delete with the correct where clause", async () => {
      const deleteChain = {
        where: vi.fn().mockResolvedValue(undefined),
      };
      db.delete.mockReturnValue(deleteChain);

      const repo = createFavouritesRepository(db as unknown as DbExecutor);
      await repo.removeFavourite(CUSTOMER_ID, VENDOR_ID);

      expect(db.delete).toHaveBeenCalledOnce();
      expect(deleteChain.where).toHaveBeenCalledOnce();
    });
  });

  // ── listFavourites ──────────────────────────────────────────────────────────

  describe("listFavourites", () => {
    it("returns results ordered newest-first (orderBy is called on first select chain)", async () => {
      const vendorRow = {
        favouriteId: stubFavouriteRow.id,
        vendorId: String(VENDOR_ID),
        vendorSlug: "test-vendor",
        businessName: "Test Vendor",
        ratingAvg: 450,
        ratingCount: 12,
        verificationStatus: "verified",
        savedAt: new Date("2024-01-01T10:00:00Z"),
      };

      // First select: favourites JOIN vendor_profiles → resolves via orderBy
      const selectChain1 = makeChain([vendorRow]);
      // Second select: services batch → also resolves via orderBy
      const selectChain2 = makeChain([]);
      let callCount = 0;
      db.select.mockImplementation(() => {
        callCount++;
        return callCount === 1 ? selectChain1 : selectChain2;
      });

      const repo = createFavouritesRepository(db as unknown as DbExecutor);
      const results = await repo.listFavourites(CUSTOMER_ID);

      expect(results).toHaveLength(1);
      expect(results[0]?.vendorId).toBe(VENDOR_ID);
      expect(selectChain1.orderBy).toHaveBeenCalledOnce();
    });
  });

  // ── isFavourited ────────────────────────────────────────────────────────────

  describe("isFavourited", () => {
    it("returns true when a favourite row exists", async () => {
      const selectChain = makeChain([{ id: stubFavouriteRow.id }]);
      db.select.mockReturnValue(selectChain);

      const repo = createFavouritesRepository(db as unknown as DbExecutor);
      const result = await repo.isFavourited(CUSTOMER_ID, VENDOR_ID);

      expect(result).toBe(true);
    });

    it("returns false when no row exists", async () => {
      const selectChain = makeChain([]);
      db.select.mockReturnValue(selectChain);

      const repo = createFavouritesRepository(db as unknown as DbExecutor);
      const result = await repo.isFavourited(CUSTOMER_ID, VENDOR_ID);

      expect(result).toBe(false);
    });
  });
});
