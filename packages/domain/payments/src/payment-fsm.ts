import { AppError } from "@servyn/core";
import type { PaymentState } from "./schema";

// ── Events ───────────────────────────────────────────────────────────────────

export type PaymentFsmEvent =
  | { readonly type: "intent_created"; readonly stripePaymentIntentId: string }
  | { readonly type: "payment_captured" }
  | { readonly type: "release_requested" }
  | { readonly type: "transfer_completed" }
  | { readonly type: "refund_initiated" }
  | { readonly type: "refund_completed" }
  | { readonly type: "dispute_opened" }
  | { readonly type: "admin_review" }
  | { readonly type: "dispute_resolved_release" }
  | { readonly type: "dispute_resolved_refund" }
  | { readonly type: "dispute_withdrawn" }
  | { readonly type: "payment_failed" };

// ── Allowed transitions ───────────────────────────────────────────────────────

/**
 * Transition table: for each (fromState, eventType) pair, the allowed toState.
 * `payment_failed` is special: allowed from both `requires_payment` and `processing`.
 */
const TRANSITIONS: Readonly<
  Partial<Record<PaymentState, Partial<Record<PaymentFsmEvent["type"], PaymentState>>>>
> = {
  requires_payment: {
    intent_created: "processing",
    payment_failed: "error",
  },
  processing: {
    payment_captured: "held",
    payment_failed: "error",
  },
  held: {
    release_requested: "releasable",
    refund_initiated: "refund_pending",
    dispute_opened: "disputed",
  },
  releasable: {
    transfer_completed: "released",
    refund_initiated: "refund_pending",
  },
  refund_pending: {
    refund_completed: "refunded",
  },
  disputed: {
    admin_review: "under_review",
    // U16: resolutions are legal directly from `disputed` (e.g. a vendor
    // accepts a refund before an admin escalates). Release routes through
    // `releasable` so the existing transfer machinery applies; refunds route
    // through `refund_pending` so the Stripe webhook settles them.
    dispute_resolved_release: "releasable",
    dispute_resolved_refund: "refund_pending",
    dispute_withdrawn: "held",
  },
  under_review: {
    dispute_resolved_release: "releasable",
    dispute_resolved_refund: "refund_pending",
    dispute_withdrawn: "held",
  },
};

/**
 * The single payment state mutator (architecture §11, code-standard §8, AD-06).
 *
 * Pure — no I/O. The caller owns DB persistence and idempotency.
 * Disallowed transitions throw AppError CONFLICT (409).
 */
export function transitionPayment(
  current: PaymentState,
  event: PaymentFsmEvent,
): PaymentState {
  const allowed = TRANSITIONS[current];
  if (!allowed) {
    throw new AppError(
      "CONFLICT",
      `Payment in terminal state '${current}' cannot be transitioned.`,
      409,
      { currentState: current, event: event.type },
    );
  }
  const next = allowed[event.type];
  if (!next) {
    throw new AppError(
      "CONFLICT",
      `Cannot apply '${event.type}' to a payment in state '${current}'.`,
      409,
      { currentState: current, event: event.type },
    );
  }
  return next;
}
