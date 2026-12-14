import "server-only";
import { z } from "zod/v4";
import { asOrderId, asUserId } from "@servyn/core";
import { getDb } from "@servyn/db";
import { createReviewsRepository } from "@servyn/domain-reviews";
import { createIdentityRepository } from "@servyn/domain-identity";
import { createLogger } from "@servyn/observability";
import { inngest } from "./client";

const logger = createLogger({ service: "web", module: "inngest.order-review-invite" });

const OrderDeliveredPayloadSchema = z.object({
  orderId: z.string().min(1),
  customerId: z.string().min(1),
  productTitle: z.string().min(1),
  sellerId: z.string().min(1),
});

/**
 * Inngest function: order.review-invite (U27)
 *
 * Triggered by `order/delivered`. Sends a one-time review-invite notification
 * to the customer via the centralised `notification/send` fan-out.
 * Silently skips if a review already exists for the order (idempotent).
 */
export const orderReviewInvite = inngest.createFunction(
  { id: "order.review-invite" },
  { event: "order/delivered" },
  async ({ event, step }) => {
    const parsed = OrderDeliveredPayloadSchema.safeParse(event.data);
    if (!parsed.success) {
      logger.warn("order-review-invite received invalid payload", { eventId: event.id });
      return { skipped: true, reason: "invalid_payload" };
    }
    const { orderId, customerId, productTitle } = parsed.data;

    // Step 1: idempotency guard — skip if already reviewed.
    const alreadyReviewed = await step.run("check-existing-review", async () => {
      const db = getDb();
      const reviewsRepo = createReviewsRepository(db);
      const existing = await reviewsRepo.findReviewByOrderId(asOrderId(orderId));
      return existing !== null;
    });

    if (alreadyReviewed) {
      logger.info("order-review-invite skipped — review already exists", { orderId });
      return { skipped: true, reason: "already_reviewed" };
    }

    // Step 2: resolve customer details and emit notification/send.
    return step.run("send-order-review-invite", async () => {
      const db = getDb();
      const reviewsRepo = createReviewsRepository(db);
      const identityRepo = createIdentityRepository(db);

      // Re-check inside the send step in case the customer reviewed between steps.
      const existingReview = await reviewsRepo.findReviewByOrderId(asOrderId(orderId));
      if (existingReview) {
        logger.info("order-review-invite skipped — review submitted between steps", { orderId });
        return { skipped: true, reason: "already_reviewed" };
      }

      const [customerProfile, customerUser] = await Promise.all([
        identityRepo.findCustomerProfileByUserId(asUserId(customerId)),
        identityRepo.findUserById(asUserId(customerId)),
      ]);

      if (!customerUser?.email) {
        logger.warn("order-review-invite skipped — no customer email", { orderId, customerId });
        return { skipped: true, reason: "no_email" };
      }

      const recipientName =
        customerProfile?.displayName?.trim().split(/\s+/)[0] ?? "there";
      const appUrl = process.env["NEXT_PUBLIC_APP_URL"] ?? "https://servyn.net";
      const reviewUrl = `${appUrl}/orders/${orderId}/review`;

      const emailSubject = `How was your order of "${productTitle}"?`;
      const emailText = [
        `Hi ${recipientName},`,
        "",
        `Your order of "${productTitle}" has been delivered.`,
        "We'd love to hear how it went — your review helps others in the community find great sellers.",
        "",
        "Leave a review (takes about a minute):",
        reviewUrl,
        "",
        "Reviews are checked before appearing publicly.",
        "",
        "— SERVYN LTD",
      ].join("\n");

      await inngest.send({
        name: "notification/send",
        data: {
          userId: customerId,
          eventType: "review_invited",
          channels: ["email", "in_app"],
          email: {
            to: customerUser.email,
            subject: emailSubject,
            text: emailText,
          },
          inApp: {
            title: "How was your order?",
            body: `Leave a review for "${productTitle}" — it helps others in the community.`,
            url: `/orders/${orderId}/review`,
          },
        },
      });

      logger.info("order-review-invite notification/send emitted", {
        orderId,
        to: customerUser.email,
      });
      return { sent: true, orderId };
    });
  },
);
