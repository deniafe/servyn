import "server-only";
import { z } from "zod/v4";
import { asOrderId, asPaymentId, asUserId } from "@servyn/core";
import { getDb, withTransaction } from "@servyn/db";
import { createCommerceRepository } from "@servyn/domain-commerce";
import { createIdentityRepository } from "@servyn/domain-identity";
import { createPaymentsRepository, transitionPayment } from "@servyn/domain-payments";
import { createVendorRepository } from "@servyn/domain-catalog";
import { createLogger } from "@servyn/observability";
import { getStripeClient } from "@/lib/stripe";
import { inngest } from "./client";

const logger = createLogger({ service: "web", module: "inngest.order-auto-release" });

const OrderAutoReleasePayloadSchema = z.object({
  paymentId: z.string().min(1),
  orderId: z.string().min(1),
  releaseAt: z.string().min(1).optional(),
});

function resolveAutoReleaseOverrideMs(): number | null {
  if (process.env["VERCEL_ENV"] === "production") return null;
  const raw = process.env["SERVYN_ORDER_AUTO_RELEASE_MS"];
  if (!raw) return null;
  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

/**
 * Inngest function: order-auto-release (U28).
 *
 * Triggered when a seller marks an order delivered. Sleeps for 7 days (or until
 * `releaseAt`), then verifies the payment is still `releasable` and no return
 * has been requested before issuing a Stripe transfer to the seller's Connect account.
 *
 * Cancelled when a refund is initiated for the same payment
 * (the cancel/refund routes emit `orders/auto-release-cancel`).
 */
export const orderAutoRelease = inngest.createFunction(
  {
    id: "order-auto-release",
    name: "Order: 7-day auto-release after delivery",
    cancelOn: [{ event: "orders/auto-release-cancel", match: "data.paymentId" }],
  },
  { event: "orders/auto-release" },
  async ({ event, step }) => {
    const parsed = OrderAutoReleasePayloadSchema.safeParse(event.data);
    if (!parsed.success) {
      logger.warn("order_auto_release_invalid_payload", { eventId: event.id });
      return { skipped: true, reason: "invalid_payload" };
    }
    const { paymentId, orderId, releaseAt } = parsed.data;

    // Durable 7-day wait (shortenable in non-production via SERVYN_ORDER_AUTO_RELEASE_MS)
    const overrideMs = resolveAutoReleaseOverrideMs();
    if (overrideMs !== null) {
      await step.sleep("wait-7d-release-window", overrideMs);
    } else if (releaseAt) {
      const target = new Date(releaseAt);
      if (!Number.isNaN(target.getTime())) {
        await step.sleepUntil("wait-7d-release-window", target);
      } else {
        await step.sleep("wait-7d-release-window", "7d");
      }
    } else {
      await step.sleep("wait-7d-release-window", "7d");
    }

    // Step 1: Check payment state & open return guard
    const eligibility = await step.run("check-release-eligibility", async () => {
      const db = getDb();
      const paymentsRepo = createPaymentsRepository(db);
      const commerceRepo = createCommerceRepository(db);
      const [payment, order] = await Promise.all([
        paymentsRepo.findPaymentById(asPaymentId(paymentId)),
        commerceRepo.findOrderById(asOrderId(orderId)),
      ]);

      if (!payment || payment.state !== "releasable") {
        return {
          eligible: false as const,
          reason: `payment state is ${payment?.state ?? "missing"}`,
        };
      }
      if (!order || order.status !== "delivered" || order.returnRequestedAt !== null) {
        return {
          eligible: false as const,
          reason:
            order?.returnRequestedAt !== null && order?.returnRequestedAt !== undefined
              ? "open return request"
              : `order status is ${order?.status ?? "missing"}`,
        };
      }

      return {
        eligible: true as const,
        vendorShareMinor: payment.vendorShare.amountMinor,
        sellerId: String(order.sellerId),
      };
    });

    if (!eligibility.eligible) {
      logger.info("order_auto_release_skipped", {
        paymentId,
        orderId,
        reason: eligibility.reason,
      });
      return { skipped: true, reason: eligibility.reason };
    }

    // Step 2: Issue Stripe transfer to seller's Connect account
    const transferResult = await step.run("transfer-to-seller", async () => {
      const db = getDb();
      const paymentsRepo = createPaymentsRepository(db);
      const vendorRepo = createVendorRepository(db);

      const vendorProfile = await vendorRepo.findVendorProfileByUserId(eligibility.sellerId);
      if (!vendorProfile?.stripeAccountId) {
        logger.warn("order_auto_release_no_stripe_account", { orderId, paymentId });
        return { transferred: false as const, reason: "no_stripe_connect_account" };
      }

      const freshPayment = await paymentsRepo.findPaymentById(asPaymentId(paymentId));
      if (!freshPayment || freshPayment.state !== "releasable") {
        return {
          transferred: false as const,
          reason: `payment state is ${freshPayment?.state ?? "missing"}`,
        };
      }

      const stripe = getStripeClient();
      const transfer = await stripe.transfers.create(
        {
          amount: freshPayment.vendorShare.amountMinor,
          currency: "gbp",
          destination: vendorProfile.stripeAccountId,
          metadata: { orderId, paymentId, releaseBasis: "delivery" },
        },
        { idempotencyKey: `order-release-${paymentId}` },
      );

      // Persist transfer + transition FSM to released
      await withTransaction(async (tx) => {
        const txPayments = createPaymentsRepository(tx);
        await txPayments.insertTransfer({
          paymentId: asPaymentId(paymentId),
          stripeTransferId: transfer.id,
          amount: freshPayment.vendorShare,
        });
        const nextState = transitionPayment(freshPayment.state, { type: "transfer_completed" });
        await txPayments.updatePaymentState(asPaymentId(paymentId), nextState, {
          releasedAt: new Date(),
          releaseBasis: "delivery",
        });
      });

      logger.info("order_auto_release_transferred", {
        paymentId,
        orderId,
        transferId: transfer.id,
        amountMinor: freshPayment.vendorShare.amountMinor,
      });

      return {
        transferred: true as const,
        transferId: transfer.id,
        sellerId: eligibility.sellerId,
      };
    });

    if (!transferResult.transferred) {
      return { skipped: true, reason: transferResult.reason };
    }

    // Step 3: Notify seller
    await step.run("notify-seller", async () => {
      const db = getDb();
      const identityRepo = createIdentityRepository(db);
      const sellerUser = await identityRepo
        .findUserById(asUserId(transferResult.sellerId))
        .catch(() => null);

      const orderRef = orderId.slice(0, 8).toUpperCase();
      const bodyText = `Payment for order #${orderRef} has been released to your account.`;

      await inngest.send({
        name: "notification/send",
        data: {
          userId: transferResult.sellerId,
          eventType: "order_payment_released",
          channels: sellerUser?.email ? ["in_app", "email"] : ["in_app"],
          ...(sellerUser?.email
            ? {
                email: {
                  to: sellerUser.email,
                  subject: `Payment released for order #${orderRef}`,
                  text: bodyText,
                },
              }
            : {}),
          inApp: {
            title: "Payment released",
            body: bodyText,
            url: `/seller/orders/${orderId}`,
          },
        },
      });
    });

    return { released: true, paymentId, orderId };
  },
);
