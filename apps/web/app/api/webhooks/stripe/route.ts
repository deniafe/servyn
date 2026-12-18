import "server-only";
import { NextRequest, NextResponse } from "next/server";
import type Stripe from "stripe";
import { eq, getDb, liveInvoices, withTransaction } from "@servyn/db";
import { createLogger } from "@servyn/observability";
import { createAdminRepository } from "@servyn/domain-admin";
import { createBookingRepository } from "@servyn/domain-booking";
import { createPaymentsRepository, transitionPayment } from "@servyn/domain-payments";
import { createVendorRepository } from "@servyn/domain-catalog";
import { createCommerceRepository } from "@servyn/domain-commerce";
import { asOrderId } from "@servyn/core";
import { inngest } from "@/inngest/client";
import { appendStatusHistory } from "@/lib/order-status";
import { getStripeClient } from "@/lib/stripe";

const logger = createLogger({ service: "web", module: "api.webhooks.stripe" });

export async function POST(req: NextRequest): Promise<NextResponse> {
  const sig = req.headers.get("stripe-signature");
  if (!sig) {
    return NextResponse.json(
      { ok: false, error: { code: "VALIDATION_ERROR", message: "Missing Stripe-Signature header" } },
      { status: 400 },
    );
  }

  const webhookSecret = process.env["STRIPE_WEBHOOK_SECRET"];
  if (!webhookSecret) {
    logger.error("stripe_webhook_secret_missing", {});
    return NextResponse.json(
      { ok: false, error: { code: "INTERNAL_ERROR", message: "Webhook secret not configured" } },
      { status: 500 },
    );
  }

  // Raw body required by Stripe signature verification (Next.js App Router)
  const rawBody = await req.arrayBuffer();
  const rawBuffer = Buffer.from(rawBody);

  let event: Stripe.Event;
  try {
    const stripe = getStripeClient();
    event = stripe.webhooks.constructEvent(rawBuffer, sig, webhookSecret);
  } catch {
    return NextResponse.json(
      { ok: false, error: { code: "UNAUTHORIZED", message: "Invalid webhook signature" } },
      { status: 400 },
    );
  }

  const db = getDb();
  const adminRepo = createAdminRepository(db);
  const paymentsRepo = createPaymentsRepository(db);

  // ── Deduplication ──────────────────────────────────────────────────────────
  const { event: webhookRow, alreadyProcessed } = await adminRepo.upsertWebhookEvent({
    provider: "stripe",
    eventId: event.id,
    type: event.type,
    payload: event as unknown as Record<string, unknown>,
    state: "received",
  });

  if (alreadyProcessed) {
    logger.info("stripe_webhook_duplicate", { stripeEventId: event.id, type: event.type });
    return NextResponse.json({ ok: true, duplicate: true });
  }

  // ── Dispatch ───────────────────────────────────────────────────────────────
  try {
    switch (event.type) {
      case "payment_intent.succeeded": {
        const pi = event.data.object as Stripe.PaymentIntent;

        if (pi.metadata?.kind === "order" && pi.metadata?.orderId) {
          // Order payment (U25 extended in U28)
          const orderId = asOrderId(pi.metadata.orderId);
          const commerceRepo = createCommerceRepository(db);
          const order = await commerceRepo.findOrderById(orderId);
          if (order && order.status === "pending") {
            const orderPayment = await paymentsRepo.findPaymentByOrderId(orderId);

            await withTransaction(async (tx) => {
              const txPayments = createPaymentsRepository(tx);
              const txCommerce = createCommerceRepository(tx);

              // Drive FSM: (requires_payment → processing if legacy) → held
              if (orderPayment) {
                let currentState = orderPayment.state;
                if (currentState === "requires_payment") {
                  currentState = transitionPayment(currentState, {
                    type: "intent_created",
                    stripePaymentIntentId: pi.id,
                  });
                }
                if (currentState === "processing") {
                  const nextState = transitionPayment(currentState, {
                    type: "payment_captured",
                  });
                  await txPayments.updatePaymentState(orderPayment.id, nextState, {
                    heldAt: new Date(),
                  });
                }
              }

              const nextDelivery = appendStatusHistory(order.delivery, "confirmed");
              await txCommerce.updateOrderStatus(orderId, "confirmed", nextDelivery);
              await txCommerce.clearCartForUser(order.customerId);
            });

            if (pi.metadata.customerId) {
              try {
                await inngest.send({
                  name: "notification/send",
                  data: {
                    userId: pi.metadata.customerId,
                    eventType: "order_placed",
                    channels: ["email", "in_app"],
                    inApp: {
                      title: "Order confirmed",
                      body: "Your order has been placed.",
                      url: `/orders/${String(orderId)}`,
                    },
                  },
                });
              } catch (inngestErr) {
                logger.warn("stripe_order_inngest_send_failed", {
                  orderId: String(orderId),
                  error: inngestErr instanceof Error ? inngestErr.message : String(inngestErr),
                });
              }
            }
            logger.info("stripe_order_confirmed", { orderId: String(orderId), piId: pi.id });
          } else {
            logger.info("stripe_order_intent_succeeded_idempotent", {
              orderId: String(orderId),
              status: order?.status ?? "missing",
            });
          }
        } else if (pi.metadata?.invoiceId) {
          const [inv] = await db
            .select({
              id: liveInvoices.id,
              refId: liveInvoices.refId,
              status: liveInvoices.status,
            })
            .from(liveInvoices)
            .where(eq(liveInvoices.id, pi.metadata.invoiceId))
            .limit(1);

          if (inv && inv.status === "sent") {
            await db
              .update(liveInvoices)
              .set({
                status: "paid_held",
                stripeSessionId: pi.id,
                paidAt: new Date(),
              })
              .where(eq(liveInvoices.id, inv.id));
            logger.info("stripe_live_invoice_paid", {
              invoiceId: inv.id,
              refId: inv.refId,
              piId: pi.id,
            });
          } else {
            logger.info("stripe_live_invoice_succeeded_idempotent", {
              invoiceId: pi.metadata.invoiceId,
              status: inv?.status ?? "missing",
            });
          }
        } else {
          // Booking payment
          const payment = await paymentsRepo.findPaymentByStripePaymentIntentId(pi.id);
          if (payment && payment.state === "processing") {
            await withTransaction(async (tx) => {
              const txPayments = createPaymentsRepository(tx);
              const txBooking = createBookingRepository(tx);
              const nextState = transitionPayment(payment.state, { type: "payment_captured" });
              await txPayments.updatePaymentState(payment.id, nextState, { heldAt: new Date() });

              if (payment.bookingId) {
                const booking = await txBooking.findBookingById(payment.bookingId);
                if (booking && booking.status === "accepted") {
                  await txBooking.attachPaymentToBooking(booking.id, payment.id);
                  await txBooking.applyTransition({
                    bookingId: booking.id,
                    event: { type: "payment_captured", capturedVia: "stripe" },
                    actorId: booking.customerId,
                    metadata: { capturedVia: "stripe" },
                  });
                }
              }
            });
            logger.info("stripe_payment_captured", { paymentId: payment.id, piId: pi.id });
          } else if (payment) {
            logger.info("stripe_payment_intent_succeeded_idempotent", {
              paymentId: payment.id,
              state: payment.state,
            });
          }
        }
        break;
      }

      case "payment_intent.payment_failed": {
        const pi = event.data.object as Stripe.PaymentIntent;
        const payment = await paymentsRepo.findPaymentByStripePaymentIntentId(pi.id);
        if (payment && (payment.state === "processing" || payment.state === "requires_payment")) {
          const nextState = transitionPayment(payment.state, { type: "payment_failed" });
          await paymentsRepo.updatePaymentState(payment.id, nextState);
          logger.info("stripe_payment_failed", { paymentId: payment.id, piId: pi.id });
        }
        break;
      }

      case "account.updated": {
        const account = event.data.object as Stripe.Account;
        const vendorRepo = createVendorRepository(db);
        const vendor = await vendorRepo.findVendorByStripeAccountId(account.id);
        if (vendor) {
          await vendorRepo.updateVendorConnectStatus(vendor.id as string, {
            connectChargesEnabled: account.charges_enabled,
            connectPayoutsEnabled: account.payouts_enabled,
            connectDetailsSubmitted: account.details_submitted,
          });
          logger.info("stripe_account_updated", {
            stripeAccountId: account.id,
            chargesEnabled: account.charges_enabled,
          });
        }
        break;
      }

      case "charge.refund.updated": {
        const refund = event.data.object as Stripe.Refund;
        if (refund.status === "succeeded") {
          let payment = await paymentsRepo.findPaymentByStripeRefundId(refund.id);
          if (!payment && typeof refund.payment_intent === "string") {
            payment = await paymentsRepo.findPaymentByStripePaymentIntentId(refund.payment_intent);
          }
          if (payment && payment.state === "refund_pending") {
            const nextState = transitionPayment(payment.state, { type: "refund_completed" });
            await paymentsRepo.updatePaymentState(payment.id, nextState);
            logger.info("stripe_refund_completed", {
              paymentId: payment.id,
              stripeRefundId: refund.id,
            });
          } else if (!payment) {
            const invoiceId = refund.metadata?.invoiceId;
            const [inv] = invoiceId
              ? await db
                  .select({
                    id: liveInvoices.id,
                    refId: liveInvoices.refId,
                    status: liveInvoices.status,
                  })
                  .from(liveInvoices)
                  .where(eq(liveInvoices.id, invoiceId))
                  .limit(1)
              : typeof refund.payment_intent === "string"
                ? await db
                    .select({
                      id: liveInvoices.id,
                      refId: liveInvoices.refId,
                      status: liveInvoices.status,
                    })
                    .from(liveInvoices)
                    .where(eq(liveInvoices.stripeSessionId, refund.payment_intent))
                    .limit(1)
                : [];

            if (inv && inv.status !== "refunded") {
              await db
                .update(liveInvoices)
                .set({ status: "refunded", disputed: false, autoReleaseAt: null })
                .where(eq(liveInvoices.id, inv.id));
              logger.info("stripe_live_invoice_refunded", {
                invoiceId: inv.id,
                refId: inv.refId,
                stripeRefundId: refund.id,
              });
            }
          }
        }
        break;
      }

      case "transfer.created": {
        logger.info("stripe_transfer_created", { stripeEventId: event.id });
        break;
      }

      default:
        logger.info("stripe_webhook_unhandled", { type: event.type });
    }

    await adminRepo.updateWebhookEventState(webhookRow.id, "processed", new Date());
    return NextResponse.json({ ok: true });
  } catch (err) {
    logger.error("stripe_webhook_handler_error", {
      stripeEventId: event.id,
      type: event.type,
      error: err instanceof Error ? err.message : String(err),
    });
    // Return 200 to prevent Stripe retries (signature verified — event is legitimate)
    await adminRepo
      .updateWebhookEventState(webhookRow.id, "failed", new Date())
      .catch(() => undefined);
    return NextResponse.json({ ok: false, error: "handler_error" });
  }
}
