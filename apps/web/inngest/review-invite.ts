import "server-only";
import { z } from "zod/v4";
import { asBookingId, asUserId } from "@servyn/core";
import { getDb } from "@servyn/db";
import { createReviewsRepository } from "@servyn/domain-reviews";
import { createIdentityRepository } from "@servyn/domain-identity";
import { createLogger } from "@servyn/observability";
import { buildReviewInviteEmail } from "@/lib/review-emails";
import { inngest } from "./client";

const logger = createLogger({ service: "web", module: "inngest.review-invite" });

const BookingCompletedPayloadSchema = z.object({
  bookingId: z.string().min(1),
  customerId: z.string().min(1),
  vendorId: z.string().min(1),
  serviceTitle: z.string().min(1),
});

/**
 * Inngest function: review.invite (U17, updated U19)
 *
 * Triggered by `booking/completed`. Sends a one-time review-invite email to
 * the customer via the centralised `notification/send` fan-out (U19).
 * Silently skips if a review already exists for the booking (idempotent).
 */
export const reviewInvite = inngest.createFunction(
  { id: "review.invite" },
  { event: "booking/completed" },
  async ({ event, step }) => {
    const parsed = BookingCompletedPayloadSchema.safeParse(event.data);
    if (!parsed.success) {
      logger.warn("review-invite received invalid payload", { eventId: event.id });
      return { skipped: true, reason: "invalid_payload" };
    }
    const { bookingId, customerId, serviceTitle } = parsed.data;

    // Step 1: idempotency guard — cancel silently if a review already exists.
    const alreadyReviewed = await step.run("check-existing-review", async () => {
      const db = getDb();
      const reviewsRepo = createReviewsRepository(db);
      const existing = await reviewsRepo.findReviewByBookingId(asBookingId(bookingId));
      return existing !== null;
    });

    if (alreadyReviewed) {
      logger.info("review-invite skipped — review already exists", { bookingId });
      return { skipped: true, reason: "already_reviewed" };
    }

    // Step 2: resolve recipients and emit notification/send through the fan-out.
    return step.run("send-review-invite", async () => {
      const db = getDb();
      const reviewsRepo = createReviewsRepository(db);
      const identityRepo = createIdentityRepository(db);

      // Re-check inside the send step in case the customer reviewed between steps.
      const existingReview = await reviewsRepo.findReviewByBookingId(asBookingId(bookingId));
      if (existingReview) {
        logger.info("review-invite skipped — review submitted between steps", { bookingId });
        return { skipped: true, reason: "already_reviewed" };
      }

      // Resolve customer details.
      const [customerProfile, customerUser] = await Promise.all([
        identityRepo.findCustomerProfileByUserId(asUserId(customerId)),
        identityRepo.findUserById(asUserId(customerId)),
      ]);

      if (!customerUser?.email) {
        logger.warn("review-invite skipped — no customer email", { bookingId, customerId });
        return { skipped: true, reason: "no_email" };
      }

      const recipientName =
        customerProfile?.displayName?.trim().split(/\s+/)[0] ?? "there";

      // Resolve vendor name.
      let vendorName = "your provider";
      try {
        const { createVendorRepository } = await import("@servyn/domain-catalog");
        const vendorRepo = createVendorRepository(db);
        const vendorProfile = await vendorRepo.findVendorProfileById(parsed.data.vendorId);
        if (vendorProfile?.businessName) {
          vendorName = vendorProfile.businessName;
        }
      } catch (err) {
        logger.warn("review-invite could not resolve vendor name", {
          bookingId,
          error: err instanceof Error ? err.message : String(err),
        });
      }

      const emailContent = buildReviewInviteEmail({
        recipientName,
        vendorName,
        serviceTitle,
        bookingId,
      });

      // Route through the centralised fan-out so preferences are respected and
      // an in-app notification row is created alongside the email.
      await inngest.send({
        name: "notification/send",
        data: {
          userId: customerId,
          eventType: "review_invited",
          channels: ["email", "in_app"],
          email: {
            to: customerUser.email,
            subject: emailContent.subject,
            text: emailContent.text,
          },
          inApp: {
            title: "How was your experience?",
            body: `Leave a review for ${vendorName} — it helps others in the community.`,
            url: `/bookings/${bookingId}/review`,
          },
        },
      });

      logger.info("review-invite notification/send emitted", { bookingId, to: customerUser.email });
      return { sent: true, bookingId };
    });
  },
);
