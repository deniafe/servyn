import "server-only";
import { sql } from "drizzle-orm";
import { withTransaction, auditLog } from "@servyn/db";
import { AppError, asReviewId, asVendorId, asOrderId, newUlid } from "@servyn/core";
import type { DbExecutor } from "@servyn/db";
import { createReviewsRepository, type Review } from "./repository";
import { softModerationFilter } from "./moderation";
import type { ReviewModerationState, Rating } from "./schema";

export interface SubmitReviewInput {
  bookingId: string;
  customerId: string;
  vendorId: string;
  rating: Rating;
  body?: string | null;
}

export interface SubmitOrderReviewInput {
  orderId: string;
  customerId: string;
  vendorId: string; // seller's vendor_profiles.id — required for rating aggregation
  rating: Rating;
  body?: string | null;
}

export interface UpdateModerationInput {
  id: string;
  newState: ReviewModerationState;
  adminUserId: string;
}

export interface PostVendorReplyInput {
  reviewId: string;
  vendorId: string;
  reply: string;
}

export interface ReportReviewInput {
  reviewId: string;
  reporterId: string;
  reason: string;
}

/** 30-day vendor-reply edit window in milliseconds. */
const REPLY_EDIT_WINDOW_MS = 30 * 24 * 60 * 60 * 1000;

export function createReviewsService(executor: DbExecutor) {
  const repo = createReviewsRepository(executor);

  return {
    /**
     * Submit a review for a completed booking.
     *
     * Booking status and ownership guards are enforced at the web layer before
     * calling this service. Here we check for duplicate reviews, run the soft
     * moderation filter, insert, and conditionally recompute the vendor rating.
     */
    async submitReview(input: SubmitReviewInput): Promise<Review> {
      const existing = await repo.findReviewByBookingId(
        input.bookingId as Parameters<typeof repo.findReviewByBookingId>[0],
      );
      if (existing) {
        throw new AppError("CONFLICT", "A review for this booking already exists.", 409);
      }

      const bodyText = input.body?.trim() ?? "";
      const flagged = softModerationFilter(bodyText);
      const initialState: ReviewModerationState = flagged ? "pending" : "published";

      return withTransaction(async (tx) => {
        const txRepo = createReviewsRepository(tx);
        const review = await txRepo.insertReview({
          bookingId: input.bookingId,
          orderId: null,
          customerId: input.customerId,
          vendorId: input.vendorId,
          rating: input.rating,
          body: bodyText || null,
          moderationState: initialState,
        });
        if (initialState === "published") {
          await txRepo.recomputeVendorRating(asVendorId(input.vendorId));
        }
        return review;
      });
    },

    /**
     * Submit a review for a delivered order (U27).
     *
     * Ownership and status guards are applied at the route handler level before
     * calling this method. Here we check for duplicate reviews, run the soft
     * moderation filter, insert, and conditionally recompute the vendor (seller)
     * rating.
     */
    async submitOrderReview(input: SubmitOrderReviewInput): Promise<Review> {
      const bodyText = input.body?.trim() ?? "";
      const flagged = softModerationFilter(bodyText);
      const initialState: ReviewModerationState = flagged ? "pending" : "published";

      return withTransaction(async (tx) => {
        // Prevent concurrent duplicate submissions for the same order.
        await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${input.orderId}))`);

        const txRepo = createReviewsRepository(tx);
        const existing = await txRepo.findReviewByOrderId(asOrderId(input.orderId));
        if (existing) {
          throw new AppError("CONFLICT", "A review for this order already exists.", 409);
        }

        const review = await txRepo.insertReview({
          bookingId: null,
          orderId: input.orderId,
          customerId: input.customerId,
          vendorId: input.vendorId,
          rating: input.rating,
          body: bodyText || null,
          moderationState: initialState,
        });
        if (initialState === "published") {
          await txRepo.recomputeVendorRating(asVendorId(input.vendorId));
        }
        return review;
      });
    },

    /**
     * Admin: change the moderation state of a review, recompute vendor rating,
     * and write an audit log entry.
     */
    async updateModerationState(input: UpdateModerationInput): Promise<Review> {
      const existing = await repo.findReviewById(asReviewId(input.id));
      if (!existing) {
        throw new AppError("NOT_FOUND", "Review not found.", 404);
      }
      const previousState = existing.moderationState;

      return withTransaction(async (tx) => {
        const txRepo = createReviewsRepository(tx);
        const updated = await txRepo.updateModerationState(asReviewId(input.id), input.newState);
        await txRepo.recomputeVendorRating(existing.vendorId);
        await tx.insert(auditLog).values({
          id: newUlid(),
          actorId: input.adminUserId,
          action: "review.moderation_updated",
          resourceType: "review",
          resourceId: input.id,
          metadata: { from: previousState, to: input.newState },
          at: Date.now(),
        });
        return updated;
      });
    },

    /**
     * Vendor: post or edit a public reply to a published review.
     * Edit allowed within 30 days of the original reply.
     */
    async postVendorReply(input: PostVendorReplyInput): Promise<Review> {
      const existing = await repo.findReviewById(asReviewId(input.reviewId));
      if (!existing) {
        throw new AppError("NOT_FOUND", "Review not found.", 404);
      }
      if ((existing.vendorId as string) !== input.vendorId) {
        throw new AppError("FORBIDDEN", "Only the vendor who received this review can reply.", 403);
      }
      if (existing.moderationState !== "published") {
        throw new AppError(
          "INVALID_STATE_TRANSITION",
          "Replies can only be added to published reviews.",
          422,
        );
      }
      // Enforce 30-day edit window
      if (existing.vendorRepliedAt) {
        const age = Date.now() - existing.vendorRepliedAt.getTime();
        if (age > REPLY_EDIT_WINDOW_MS) {
          throw new AppError(
            "INVALID_STATE_TRANSITION",
            "The 30-day reply edit window has closed.",
            422,
          );
        }
      }

      return repo.updateVendorReply(asReviewId(input.reviewId), input.reply.trim());
    },

    /**
     * Report a review. Writes an audit log entry and transitions a published
     * review back to `pending` for admin re-review (admin decides hide/publish).
     */
    async reportReview(input: ReportReviewInput): Promise<Review> {
      const existing = await repo.findReviewById(asReviewId(input.reviewId));
      if (!existing) {
        throw new AppError("NOT_FOUND", "Review not found.", 404);
      }

      const stateChanged = existing.moderationState === "published";

      return withTransaction(async (tx) => {
        const txRepo = createReviewsRepository(tx);
        await tx.insert(auditLog).values({
          id: newUlid(),
          actorId: input.reporterId,
          action: "review.reported",
          resourceType: "review",
          resourceId: input.reviewId,
          metadata: { reason: input.reason },
          at: Date.now(),
        });

        if (stateChanged) {
          const updated = await txRepo.updateModerationState(
            asReviewId(input.reviewId),
            "pending",
          );
          await txRepo.recomputeVendorRating(existing.vendorId);
          return updated;
        }

        return existing;
      });
    },
  };
}

export type ReviewsService = ReturnType<typeof createReviewsService>;
