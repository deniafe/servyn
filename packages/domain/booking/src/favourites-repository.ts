import "server-only";
import { and, desc, eq, sql } from "drizzle-orm";
import type { DbExecutor } from "@servyn/db";
import { favourites, vendorProfiles, services } from "@servyn/db";
import {
  newUlid,
  type UserId,
  type VendorId,
} from "@servyn/core";
import type { FavouriteRow } from "@servyn/db";

// ── Domain types ──────────────────────────────────────────────────────────────

export interface FavouriteWithVendor {
  readonly favouriteId: string;
  readonly vendorId: string;
  readonly vendorSlug: string;
  readonly businessName: string;
  /** Stored as integer * 100; e.g. 450 = 4.50. Null means no reviews. */
  readonly ratingAvg: number | null;
  readonly ratingCount: number;
  readonly verificationStatus: string;
  readonly savedAt: Date;
  /** First active service — null if the vendor has no active service. */
  readonly service: {
    readonly serviceId: string;
    readonly serviceTitle: string;
    readonly startingPriceMinor: number;
  } | null;
}

// ── Repository ────────────────────────────────────────────────────────────────

export interface FavouritesRepository {
  /**
   * Save a vendor to the customer's favourites.
   * Idempotent — if the row already exists the existing row is returned,
   * no error is thrown.
   */
  addFavourite(customerId: UserId, vendorId: VendorId): Promise<FavouriteRow>;

  /** Remove a saved vendor. No-ops if the row does not exist. */
  removeFavourite(customerId: UserId, vendorId: VendorId): Promise<void>;

  /**
   * List all saved vendors for a customer, newest-first.
   * Joins vendor_profiles and their first active service for the rebook CTA.
   */
  listFavourites(customerId: UserId): Promise<FavouriteWithVendor[]>;

  /** Returns true if the customer has saved this vendor. */
  isFavourited(customerId: UserId, vendorId: VendorId): Promise<boolean>;
}

export function createFavouritesRepository(db: DbExecutor): FavouritesRepository {
  return {
    async addFavourite(customerId, vendorId) {
      // ON CONFLICT DO NOTHING — returns the inserted row; if the row already
      // exists the INSERT is a no-op so we re-read it via a follow-up SELECT.
      const inserted = await db
        .insert(favourites)
        .values({
          id: newUlid(),
          customerId: customerId as string,
          vendorId: vendorId as string,
        })
        .onConflictDoNothing()
        .returning();

      if (inserted.length > 0) {
        return inserted[0] as FavouriteRow;
      }

      // Row already existed — fetch and return it.
      const existing = await db
        .select()
        .from(favourites)
        .where(
          and(
            eq(favourites.customerId, customerId as string),
            eq(favourites.vendorId, vendorId as string),
          ),
        )
        .limit(1);

      if (existing.length === 0) {
        // Should be unreachable but guard anyway.
        throw new Error("Failed to add or retrieve favourite row.");
      }
      return existing[0] as FavouriteRow;
    },

    async removeFavourite(customerId, vendorId) {
      await db
        .delete(favourites)
        .where(
          and(
            eq(favourites.customerId, customerId as string),
            eq(favourites.vendorId, vendorId as string),
          ),
        );
    },

    async listFavourites(customerId) {
      // Join favourites → vendor_profiles → first active service (lateral subquery).
      // Drizzle does not natively support LATERAL, so we use a plain two-query approach:
      // 1) fetch all favourite + vendor rows, ordered by savedAt desc
      // 2) batch-fetch the first active service per vendorId
      const rows = await db
        .select({
          favouriteId: favourites.id,
          vendorId: vendorProfiles.id,
          vendorSlug: vendorProfiles.slug,
          businessName: vendorProfiles.businessName,
          ratingAvg: vendorProfiles.ratingAvg,
          ratingCount: vendorProfiles.ratingCount,
          verificationStatus: vendorProfiles.verificationStatus,
          savedAt: favourites.createdAt,
        })
        .from(favourites)
        .innerJoin(vendorProfiles, eq(favourites.vendorId, vendorProfiles.id))
        .where(eq(favourites.customerId, customerId as string))
        .orderBy(desc(favourites.createdAt));

      if (rows.length === 0) return [];

      const vendorIds = rows.map((r) => r.vendorId);

      // Fetch the cheapest active service per vendor (lowest priceMinor).
      // We use a window-function query via sql template so we can do DISTINCT ON.
      const serviceRows = await db
        .select({
          vendorId: services.vendorId,
          serviceId: services.id,
          serviceTitle: services.title,
          startingPriceMinor: services.priceMinor,
        })
        .from(services)
        .where(
          and(
            eq(services.listingStatus, "active"),
            sql`${services.vendorId} = ANY(${sql`ARRAY[${sql.join(
              vendorIds.map((id) => sql`${id}`),
              sql`, `,
            )}]::text[]`})`,
          ),
        )
        .orderBy(services.vendorId, services.priceMinor);

      // Keep only the first (cheapest) service per vendor.
      const serviceByVendor = new Map<
        string,
        { serviceId: string; serviceTitle: string; startingPriceMinor: number }
      >();
      for (const svc of serviceRows) {
        if (!serviceByVendor.has(svc.vendorId)) {
          serviceByVendor.set(svc.vendorId, {
            serviceId: svc.serviceId,
            serviceTitle: svc.serviceTitle,
            startingPriceMinor: svc.startingPriceMinor,
          });
        }
      }

      return rows.map((r): FavouriteWithVendor => ({
        favouriteId: r.favouriteId,
        vendorId: r.vendorId,
        vendorSlug: r.vendorSlug,
        businessName: r.businessName,
        ratingAvg: r.ratingCount === 0 ? null : r.ratingAvg,
        ratingCount: r.ratingCount,
        verificationStatus: r.verificationStatus,
        savedAt: r.savedAt,
        service: serviceByVendor.get(r.vendorId) ?? null,
      }));
    },

    async isFavourited(customerId, vendorId) {
      const result = await db
        .select({ id: favourites.id })
        .from(favourites)
        .where(
          and(
            eq(favourites.customerId, customerId as string),
            eq(favourites.vendorId, vendorId as string),
          ),
        )
        .limit(1);
      return result.length > 0;
    },
  };
}
