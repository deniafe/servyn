import "server-only";
import { and, desc, eq, lt, sql } from "drizzle-orm";
import type { DbExecutor } from "@servyn/db";
import { reviews, vendorProfiles, orders, orderItems, type ReviewRow, type NewReviewRow } from "@servyn/db";
import {
  asReviewId,
  asBookingId,
  asOrderId,
  asUserId,
  asVendorId,
  newUlid,
  type ReviewId,
  type BookingId,
  type OrderId,
  type UserId,
  type VendorId,
  type ProductId,
} from "@servyn/core";
import { ReviewModerationStateSchema, type ReviewModerationState, type Rating } from "./schema";

export interface Review {
  id: ReviewId;
  bookingId: BookingId | null;
  orderId: OrderId | null;
  customerId: UserId;
  vendorId: VendorId;
  rating: Rating;
  body: string | null;
  moderationState: ReviewModerationState;
  vendorReply: string | null;
  vendorRepliedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export function mapReview(row: ReviewRow): Review {
  return {
    id: asReviewId(row.id),
    bookingId:
      row.bookingId !== null && row.bookingId !== undefined ? asBookingId(row.bookingId) : null,
    orderId: row.orderId !== null && row.orderId !== undefined ? asOrderId(row.orderId) : null,
    customerId: asUserId(row.customerId),
    vendorId: asVendorId(row.vendorId),
    rating: row.rating,
    body: row.body ?? null,
    moderationState: ReviewModerationStateSchema.parse(row.moderationState),
    vendorReply: row.vendorReply ?? null,
    vendorRepliedAt: row.vendorRepliedAt ?? null,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export function createReviewsRepository(executor: DbExecutor) {
  return {
    async insertReview(data: Omit<NewReviewRow, "id">): Promise<Review> {
      const id = newUlid();
      const [row] = await executor
        .insert(reviews)
        .values({ ...data, id })
        .returning();
      if (!row) throw new Error("Insert review returned no row");
      return mapReview(row);
    },

    async findReviewsByVendorId(vendorId: VendorId): Promise<Review[]> {
      const rows = await executor.select().from(reviews).where(eq(reviews.vendorId, vendorId));
      return rows.map(mapReview);
    },

    /** All published reviews for a vendor, newest first. */
    async findPublishedReviewsByVendorId(vendorId: VendorId): Promise<Review[]> {
      const rows = await executor
        .select()
        .from(reviews)
        .where(
          and(
            eq(reviews.vendorId, vendorId),
            eq(reviews.moderationState, "published"),
          ),
        )
        .orderBy(desc(reviews.createdAt));
      return rows.map(mapReview);
    },

    async findReviewById(id: ReviewId): Promise<Review | null> {
      const [row] = await executor
        .select()
        .from(reviews)
        .where(eq(reviews.id, id))
        .limit(1);
      return row ? mapReview(row) : null;
    },

    async findReviewByBookingId(bookingId: BookingId): Promise<Review | null> {
      const [row] = await executor
        .select()
        .from(reviews)
        .where(eq(reviews.bookingId, bookingId))
        .limit(1);
      return row ? mapReview(row) : null;
    },

    async findReviewByOrderId(orderId: OrderId): Promise<Review | null> {
      const [row] = await executor
        .select()
        .from(reviews)
        .where(eq(reviews.orderId, orderId))
        .limit(1);
      return row ? mapReview(row) : null;
    },

    async updateModerationState(id: ReviewId, state: ReviewModerationState): Promise<Review> {
      const [row] = await executor
        .update(reviews)
        .set({ moderationState: state, updatedAt: new Date() })
        .where(eq(reviews.id, id))
        .returning();
      if (!row) throw new Error("Review moderation update returned no row");
      return mapReview(row);
    },

    async updateVendorReply(id: ReviewId, reply: string): Promise<Review> {
      const now = new Date();
      const [row] = await executor
        .update(reviews)
        .set({ vendorReply: reply, vendorRepliedAt: now, updatedAt: now })
        .where(eq(reviews.id, id))
        .returning();
      if (!row) throw new Error("Vendor reply update returned no row");
      return mapReview(row);
    },

    /**
     * Cursor-paginated list for the admin moderation queue.
     * Ordered newest-first. cursor = the `createdAt` ISO string of the last
     * item seen; pass items older than that cursor on the next page.
     */
    async findAllForModeration(opts?: {
      state?: ReviewModerationState | null;
      cursor?: string | null;
      limit?: number;
    }): Promise<Review[]> {
      const limit = Math.min(opts?.limit ?? 25, 100);
      const conditions = [];
      if (opts?.state) {
        conditions.push(eq(reviews.moderationState, opts.state));
      }
      if (opts?.cursor) {
        // Newest-first pagination: fetch items created before the cursor.
        conditions.push(lt(reviews.createdAt, new Date(opts.cursor)));
      }

      const rows = await executor
        .select()
        .from(reviews)
        .where(conditions.length > 0 ? and(...conditions) : undefined)
        .orderBy(desc(reviews.createdAt))
        .limit(limit);
      return rows.map(mapReview);
    },

    /**
     * Cursor-paginated published reviews for a specific product, identified by the
     * order items that reference it. Ordered newest-first.
     * Uses the orders → order_items join to find orders containing this product,
     * then retrieves reviews linked by order_id.
     */
    async findPublishedReviewsByProductId(
      productId: ProductId,
      opts?: { cursor?: string | null; limit?: number },
    ): Promise<Review[]> {
      const limit = Math.min(opts?.limit ?? 20, 100);

      const rows = await executor
        .select()
        .from(reviews)
        .where(
          and(
            eq(reviews.moderationState, "published"),
            sql`${reviews.orderId} IS NOT NULL`,
            sql`EXISTS (
              SELECT 1 FROM ${orders}
              INNER JOIN ${orderItems} ON ${orderItems.orderId} = ${orders.id}
              WHERE ${orders.id} = ${reviews.orderId}
                AND ${orderItems.productId} = ${String(productId)}
            )`,
            ...(opts?.cursor
              ? [lt(reviews.createdAt, new Date(opts.cursor))]
              : []),
          ),
        )
        .orderBy(desc(reviews.createdAt))
        .limit(limit);

      return rows.map(mapReview);
    },

    /**
     * Aggregate published review count and average rating for a product.
     */
    async getProductReviewStats(
      productId: ProductId,
    ): Promise<{ reviewCount: number; avgRating: number }> {
      const [agg] = await executor
        .select({
          count: sql<string>`COUNT(*)`,
          avg: sql<string>`COALESCE(AVG(${reviews.rating}), 0)`,
        })
        .from(reviews)
        .where(
          and(
            eq(reviews.moderationState, "published"),
            sql`${reviews.orderId} IS NOT NULL`,
            sql`EXISTS (
              SELECT 1 FROM ${orders}
              INNER JOIN ${orderItems} ON ${orderItems.orderId} = ${orders.id}
              WHERE ${orders.id} = ${reviews.orderId}
                AND ${orderItems.productId} = ${String(productId)}
            )`,
          ),
        );

      return {
        reviewCount: parseInt(agg?.count ?? "0", 10),
        avgRating: parseFloat(agg?.avg ?? "0"),
      };
    },

    /**
     * Recompute and persist vendor_profiles.rating_avg and rating_count
     * from all published reviews for the given vendor. Must be called inside
     * the same transaction as the review state change that triggered it.
     */
    async recomputeVendorRating(vendorId: VendorId): Promise<void> {
      const [agg] = await executor
        .select({
          avgRating: sql<number>`COALESCE(ROUND(AVG(${reviews.rating}) * 100), 0)`,
          count: sql<number>`COUNT(*)`,
        })
        .from(reviews)
        .where(
          and(
            eq(reviews.vendorId, vendorId),
            eq(reviews.moderationState, "published"),
          ),
        );

      const avgRating = Number(agg?.avgRating ?? 0);
      const count = Number(agg?.count ?? 0);

      await executor
        .update(vendorProfiles)
        .set({ ratingAvg: avgRating, ratingCount: count })
        .where(eq(vendorProfiles.id, vendorId));
    },
  };
}

export type ReviewsRepository = ReturnType<typeof createReviewsRepository>;
