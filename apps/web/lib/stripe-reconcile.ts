import "server-only";
import { asBookingId, asOrderId } from "@servyn/core";
import { withTransaction, type DbExecutor } from "@servyn/db";
import { createBookingRepository } from "@servyn/domain-booking";
import { createCommerceRepository } from "@servyn/domain-commerce";
import { createPaymentsRepository, transitionPayment } from "@servyn/domain-payments";
import { createLogger } from "@servyn/observability";
import { appendStatusHistory } from "@/lib/order-status";
import { getStripeClient } from "@/lib/stripe";

const logger = createLogger({ service: "web", module: "stripe.reconcile" });

/**
 * Idempotent post-checkout reconciliation for product orders.
 * If the Stripe webhook has not arrived yet (e.g. preview environment without a
 * webhook endpoint configured), retrieves the PaymentIntent from Stripe and
 * applies the exact same `processing → held` + `confirmed` transition.
 */
export async function reconcileOrderPaymentIntent(
  orderIdRaw: string,
  db: DbExecutor,
): Promise<boolean> {
  try {
    const orderId = asOrderId(orderIdRaw);
    const commerceRepo = createCommerceRepository(db);
    const order = await commerceRepo.findOrderById(orderId);
    if (!order || order.status !== "pending" || !order.paymentIntentId) {
      return false;
    }

    const stripe = getStripeClient();
    const pi = await stripe.paymentIntents.retrieve(order.paymentIntentId);
    if (pi.status !== "succeeded") {
      return false;
    }

    let reconciled = false;
    await withTransaction(async (tx) => {
      const txPayments = createPaymentsRepository(tx);
      const txCommerce = createCommerceRepository(tx);

      const latestOrder = await txCommerce.findOrderById(orderId);
      if (!latestOrder || latestOrder.status !== "pending") {
        return;
      }

      const latestPayment = await txPayments.findPaymentByOrderId(orderId);
      if (latestPayment) {
        let currentState = latestPayment.state;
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
          await txPayments.updatePaymentState(latestPayment.id, nextState, {
            heldAt: new Date(),
          });
        }
      }

      const nextDelivery = appendStatusHistory(latestOrder.delivery, "confirmed");
      await txCommerce.updateOrderStatus(orderId, "confirmed", nextDelivery);
      await txCommerce.clearCartForUser(latestOrder.customerId);
      reconciled = true;
    });

    if (!reconciled) {
      return false;
    }

    logger.info("order_payment_reconciled", {
      orderId: String(orderId),
      piId: pi.id,
    });
    return true;
  } catch (err) {
    logger.warn("order_payment_reconcile_failed", {
      orderId: orderIdRaw,
      error: err instanceof Error ? err.message : String(err),
    });
    return false;
  }
}

/**
 * Idempotent post-checkout reconciliation for service bookings.
 * If the Stripe webhook has not arrived yet, retrieves the PaymentIntent from
 * Stripe and applies the `processing → held` + `payment_captured` transition.
 */
export async function reconcileBookingPaymentIntent(
  bookingIdRaw: string,
  db: DbExecutor,
): Promise<boolean> {
  try {
    const bookingId = asBookingId(bookingIdRaw);
    const bookingRepo = createBookingRepository(db);
    const paymentsRepo = createPaymentsRepository(db);

    const [booking, payment] = await Promise.all([
      bookingRepo.findBookingById(bookingId),
      paymentsRepo.findPaymentByBookingId(bookingId),
    ]);
    if (
      !booking ||
      booking.status !== "accepted" ||
      !payment ||
      payment.state !== "processing" ||
      !payment.stripePaymentIntentId
    ) {
      return false;
    }

    const stripe = getStripeClient();
    const pi = await stripe.paymentIntents.retrieve(payment.stripePaymentIntentId);
    if (pi.status !== "succeeded") {
      return false;
    }

    let reconciled = false;
    await withTransaction(async (tx) => {
      const txPayments = createPaymentsRepository(tx);
      const txBooking = createBookingRepository(tx);

      const [latestBooking, latestPayment] = await Promise.all([
        txBooking.findBookingById(bookingId),
        txPayments.findPaymentByBookingId(bookingId),
      ]);
      if (
        !latestBooking ||
        latestBooking.status !== "accepted" ||
        !latestPayment ||
        latestPayment.state !== "processing"
      ) {
        return;
      }

      const nextState = transitionPayment(latestPayment.state, {
        type: "payment_captured",
      });
      await txPayments.updatePaymentState(latestPayment.id, nextState, {
        heldAt: new Date(),
      });

      await txBooking.attachPaymentToBooking(latestBooking.id, latestPayment.id);
      await txBooking.applyTransition({
        bookingId: latestBooking.id,
        event: { type: "payment_captured", capturedVia: "stripe" },
        actorId: latestBooking.customerId,
        metadata: { capturedVia: "stripe" },
      });
      reconciled = true;
    });

    if (!reconciled) {
      return false;
    }

    logger.info("booking_payment_reconciled", {
      bookingId: String(bookingId),
      piId: pi.id,
    });
    return true;
  } catch (err) {
    logger.warn("booking_payment_reconcile_failed", {
      bookingId: bookingIdRaw,
      error: err instanceof Error ? err.message : String(err),
    });
    return false;
  }
}
