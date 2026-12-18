import "server-only";
import type Stripe from "stripe";
import { money, newUlid, type BookingId, type PaymentId } from "@servyn/core";
import {
  createPaymentsRepository,
  transitionPayment,
  type Payment,
  type PaymentState,
  type Transfer,
  type Refund,
  type RefundReason,
} from "@servyn/domain-payments";
import { withTransaction, type DbExecutor } from "@servyn/db";

// ── Types ─────────────────────────────────────────────────────────────────────

export interface CreatePaymentIntentParams {
  bookingId: string;
  vendorId: string;
  vendorStripeAccountId: string | null;
  /** Customer total in pence (from computeFee().customerTotal, accounts for on_top vs taken_out). */
  customerTotalMinor: number;
  platformFeeMinor: number;
  vendorShareMinor: number;
  idempotencyKey: string;
}

// ── Factory ───────────────────────────────────────────────────────────────────

/**
 * Real Stripe payment operations (arch §11, AD-06).
 * Uses Separate Charges & Transfers: platform account captures `customerTotalMinor`
 * and holds funds until release, when `transferToVendor()` transfers `vendorShareMinor`
 * to the vendor's Express account.
 * Uses `transitionPayment` (the FSM) for every state change.
 */
export function createPaymentService(stripe: Stripe, db: DbExecutor) {
  const repo = createPaymentsRepository(db);

  return {
    async createPaymentIntent(
      params: CreatePaymentIntentParams,
    ): Promise<{ clientSecret: string; paymentIntentId: string; paymentId: string }> {
      const bookingId = params.bookingId as BookingId;

      let payment = await repo.findPaymentByBookingId(bookingId);
      if (!payment) {
        payment = await repo.insertPayment({
          bookingId,
          orderId: null,
          stripePaymentIntentId: null,
          amount: money(params.customerTotalMinor),
          vendorShare: money(params.vendorShareMinor),
          platformFee: money(params.platformFeeMinor),
          state: "requires_payment",
        });
      }

      if (payment.state !== "requires_payment") {
        if (payment.stripePaymentIntentId) {
          const pi = await stripe.paymentIntents.retrieve(payment.stripePaymentIntentId);
          return {
            clientSecret: pi.client_secret ?? "",
            paymentIntentId: pi.id,
            paymentId: payment.id as string,
          };
        }
        throw new Error(`Payment ${payment.id} in unexpected state ${payment.state}`);
      }

      // Separate Charges & Transfers: charge customerTotalMinor on the platform
      // account so funds remain held until release (no transfer_data.destination).
      const pi = await stripe.paymentIntents.create(
        {
          amount: params.customerTotalMinor,
          currency: "gbp",
          automatic_payment_methods: { enabled: true },
          capture_method: "automatic",
          metadata: {
            bookingId: params.bookingId,
            vendorId: params.vendorId,
            vendorStripeAccountId: params.vendorStripeAccountId ?? "",
            platform: "servyn",
          },
        },
        { idempotencyKey: `pi-create-${params.idempotencyKey}` },
      );

      // Atomic state + stripePaymentIntentId update in one query
      const nextState = transitionPayment(payment.state, {
        type: "intent_created",
        stripePaymentIntentId: pi.id,
      });
      await repo.updatePaymentState(payment.id as PaymentId, nextState, {
        stripePaymentIntentId: pi.id,
      });

      return {
        clientSecret: pi.client_secret ?? "",
        paymentIntentId: pi.id,
        paymentId: payment.id as string,
      };
    },

    async capturePayment(bookingId: string, _paymentIntentId: string): Promise<Payment> {
      const payment = await repo.findPaymentByBookingId(bookingId as BookingId);
      if (!payment) throw new Error(`No payment row for booking ${bookingId}`);

      if (payment.state === "held") return payment;

      const nextState = transitionPayment(payment.state, { type: "payment_captured" });
      return repo.updatePaymentState(payment.id as PaymentId, nextState, {
        heldAt: new Date(),
      });
    },

    async transferToVendor(
      paymentId: string,
      vendorStripeAccountId: string,
      idempotencyKey: string,
      releaseBasis: "completion_confirm" | "auto_48h" | "delivery",
    ): Promise<Transfer> {
      const payment = await repo.findPaymentById(paymentId as PaymentId);
      if (!payment) throw new Error(`Payment ${paymentId} not found`);

      const existingTransfers = await repo.findTransfersByPaymentId(payment.id as PaymentId);
      if (existingTransfers.length > 0) {
        return existingTransfers[0]!;
      }

      if (payment.state !== "releasable") {
        throw new Error(`Payment ${paymentId} not releasable (state: ${payment.state})`);
      }

      const transfer = await stripe.transfers.create(
        {
          amount: payment.vendorShare.amountMinor,
          currency: "gbp",
          destination: vendorStripeAccountId,
          metadata: {
            paymentId,
            platform: "servyn",
          },
        },
        { idempotencyKey: `transfer-${idempotencyKey}` },
      );

      const nextState = transitionPayment(payment.state, { type: "transfer_completed" });
      return withTransaction(async (tx) => {
        const txRepo = createPaymentsRepository(tx);
        await txRepo.updatePaymentState(payment.id as PaymentId, nextState, {
          releasedAt: new Date(),
          releaseBasis,
          autoReleaseAt: null,
        });

        return txRepo.insertTransfer({
          paymentId: payment.id as PaymentId,
          stripeTransferId: transfer.id,
          amount: payment.vendorShare,
        });
      });
    },

    /**
     * U15 test-mode transfer: same guards and ledger shape as
     * `transferToVendor` but without Stripe (mirrors `captureTestPayment`).
     * Writes a `test_`-prefixed Transfer row and transitions
     * `releasable → released`.
     */

    async refundPayment(
      paymentId: string,
      reason: RefundReason,
      refundAmountMinor: number,
      idempotencyKey: string,
    ): Promise<Refund> {
      const payment = await repo.findPaymentById(paymentId as PaymentId);
      if (!payment) throw new Error(`Payment ${paymentId} not found`);
      if (!payment.stripePaymentIntentId) {
        throw new Error(`Payment ${paymentId} has no Stripe PI`);
      }

      // Validate FSM transition before calling Stripe so illegal states fail fast
      // without mutating DB if Stripe throws.
      // `held` refunds go held → refund_pending via `refund_initiated`.
      // `refund_pending` is the dispute-resolution entry state (U16:
      // `dispute_resolved_refund` already moved the payment) — retrying here
      // is safe: the Stripe idempotency key dedupes the actual refund.
      let pendingState: PaymentState;
      if (payment.state === "held") {
        pendingState = transitionPayment(payment.state, { type: "refund_initiated" });
      } else if (payment.state === "refund_pending") {
        pendingState = payment.state;
      } else {
        throw new Error(`Payment ${paymentId} not refundable (state: ${payment.state})`);
      }

      const stripeRefund = await stripe.refunds.create(
        {
          payment_intent: payment.stripePaymentIntentId,
          amount: refundAmountMinor,
          metadata: { paymentId, reason, platform: "servyn" },
        },
        { idempotencyKey: `refund-${idempotencyKey}` },
      );

      // Persist refund_pending (or immediately refunded if Stripe settled synchronously).
      // Otherwise `charge.refund.updated` webhook transitions refund_pending → refunded.
      const finalState =
        stripeRefund.status === "succeeded"
          ? transitionPayment(pendingState, { type: "refund_completed" })
          : pendingState;
      await repo.updatePaymentState(payment.id as PaymentId, finalState);

      const shareReturned = Math.floor(
        (payment.vendorShare.amountMinor * refundAmountMinor) /
          Math.max(payment.amount.amountMinor, 1),
      );

      return repo.insertRefund({
        paymentId: payment.id as PaymentId,
        stripeRefundId: stripeRefund.id,
        amount: money(refundAmountMinor),
        vendorShareReturned: money(shareReturned),
        reason,
      });
    },
  };
}

export type PaymentServiceInstance = ReturnType<typeof createPaymentService>;

// ── Test-mode transfers (U15) ──────────────────────────────────────────────────

/**
 * Stripe-free transfer path for `SERVYN_TEST_PAYMENTS` mode: identical guards
 * and ledger shape to `transferToVendor`, but the Transfer row carries a
 * `test_`-prefixed id and no Stripe call is made.
 */
export function createTransfersService(db: DbExecutor) {
  const repo = createPaymentsRepository(db);

  return {
    async transferToVendorTest(
      paymentId: string,
      releaseBasis: "completion_confirm" | "auto_48h" | "delivery",
    ): Promise<Transfer> {
      const payment = await repo.findPaymentById(paymentId as PaymentId);
      if (!payment) throw new Error(`Payment ${paymentId} not found`);

      const existingTransfers = await repo.findTransfersByPaymentId(payment.id as PaymentId);
      if (existingTransfers.length > 0) {
        return existingTransfers[0]!;
      }

      if (payment.state !== "releasable") {
        throw new Error(`Payment ${paymentId} not releasable (state: ${payment.state})`);
      }

      const nextState = transitionPayment(payment.state, { type: "transfer_completed" });
      return withTransaction(async (tx) => {
        const txRepo = createPaymentsRepository(tx);
        const updated = await txRepo.updatePaymentState(payment.id as PaymentId, nextState, {
          releasedAt: new Date(),
          releaseBasis,
          autoReleaseAt: null,
        });

        return txRepo.insertTransfer({
          paymentId: payment.id as PaymentId,
          stripeTransferId: `test_${newUlid()}`,
          amount: updated.vendorShare,
        });
      });
    },
  };
}

export type TransfersServiceInstance = ReturnType<typeof createTransfersService>;
