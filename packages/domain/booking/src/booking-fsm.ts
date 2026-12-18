import {
  money,
  ok,
  err,
  AppError,
  type Money,
  type Result,
} from "@servyn/core";
import type { PolicyVersion, Booking } from "./repository";
import type { BookingStatus } from "./schema";
import { computeRefund } from "./cancellation";

// ── Events ───────────────────────────────────────────────────────────────────

export type BookingFsmEvent =
  | { readonly type: "create_requested" }
  | { readonly type: "create_awaiting_payment"; readonly model: "instant" | "quote" }
  | { readonly type: "vendor_accept" }
  | { readonly type: "vendor_decline"; readonly reason?: string }
  | { readonly type: "payment_captured"; readonly capturedVia: "test_mode" | "stripe" }
  | { readonly type: "start_service" }
  | { readonly type: "mark_complete" }
  | { readonly type: "customer_confirm_complete" }
  | { readonly type: "auto_release_complete" }
  | { readonly type: "customer_cancel"; readonly cancelledAt: Date }
  | { readonly type: "vendor_cancel"; readonly cancelledAt: Date }
  | { readonly type: "no_show"; readonly at: Date }
  | { readonly type: "open_dispute" }
  | { readonly type: "dispute_withdrawn" }
  | { readonly type: "resolve_release" }
  | { readonly type: "resolve_refund" }
  | { readonly type: "refund_settled" }
  | { readonly type: "reschedule_proposed"; readonly proposedAt: Date }
  | { readonly type: "reschedule_confirmed"; readonly newScheduledAt: Date }
  | { readonly type: "admin_override"; readonly targetStatus: BookingStatus };

export interface TransitionNext {
  readonly status: BookingStatus;
  /** Set only by reschedule_confirmed. */
  readonly scheduledAt?: Date;
  /** Refund owed on this cancellation event (integer pence). */
  readonly refund?: Money;
}

export type TransitionResult = Result<TransitionNext, AppError>;

function invalidTransition(booking: Booking, event: BookingFsmEvent): TransitionResult {
  return err(
    new AppError(
      "INVALID_STATE_TRANSITION",
      `Cannot apply ${event.type} to a booking in status ${booking.status}.`,
      409,
      { bookingStatus: booking.status, eventType: event.type },
    ),
  );
}

/**
 * The single booking mutator (architecture §10.3, code-standard §8).
 * Pure: no I/O, no clock reads — all times arrive in the event. Side effects
 * (DB write, refund row, Inngest scheduling) happen in the caller.
 */
export function transition(
  booking: Booking,
  event: BookingFsmEvent,
  policy: PolicyVersion,
): TransitionResult {
  switch (event.type) {
    case "create_requested": {
      if (booking.status !== "requested") return invalidTransition(booking, event);
      return ok({ status: "requested" });
    }
    case "create_awaiting_payment": {
      if (booking.status !== "accepted") return invalidTransition(booking, event);
      return ok({ status: "accepted" });
    }
    case "vendor_accept": {
      if (booking.status !== "requested") return invalidTransition(booking, event);
      return ok({ status: "accepted" });
    }
    case "vendor_decline": {
      if (booking.status !== "requested") return invalidTransition(booking, event);
      return ok({ status: "declined" });
    }
    case "payment_captured": {
      if (booking.status !== "accepted") return invalidTransition(booking, event);
      return ok({ status: "confirmed" });
    }
    case "start_service": {
      if (booking.status !== "confirmed") return invalidTransition(booking, event);
      return ok({ status: "in_progress" });
    }
    case "mark_complete": {
      if (booking.status !== "in_progress" && booking.status !== "confirmed") {
        return invalidTransition(booking, event);
      }
      return ok({ status: "vendor_complete" });
    }
    case "customer_confirm_complete": {
      if (booking.status !== "vendor_complete") return invalidTransition(booking, event);
      return ok({ status: "completed" });
    }
    case "auto_release_complete": {
      if (booking.status !== "vendor_complete") return invalidTransition(booking, event);
      return ok({ status: "completed" });
    }
    case "customer_cancel": {
      const refundMinor = computeRefund(booking, policy, event.cancelledAt, "customer");
      switch (booking.status) {
        case "requested":
        case "accepted":
          // Nothing charged yet — zero refund.
          return ok({ status: "cancelled", refund: money(0) });
        case "confirmed":
        case "in_progress":
          return ok({ status: "cancelled", refund: refundMinor });
        default:
          return invalidTransition(booking, event);
      }
    }
    case "vendor_cancel": {
      switch (booking.status) {
        case "requested":
        case "accepted":
          return ok({ status: "cancelled", refund: money(0) });
        case "confirmed":
          return ok({
            status: "cancelled",
            refund: computeRefund(booking, policy, event.cancelledAt, "vendor"),
          });
        default:
          return invalidTransition(booking, event);
      }
    }
    case "no_show": {
      if (booking.status !== "confirmed") return invalidTransition(booking, event);
      return ok({
        status: "cancelled",
        refund: computeRefund(booking, policy, event.at, "no_show"),
      });
    }
    case "open_dispute": {
      if (booking.status !== "vendor_complete" && booking.status !== "completed") {
        return invalidTransition(booking, event);
      }
      return ok({ status: "disputed" });
    }
    case "dispute_withdrawn": {
      // U16: the customer withdraws before resolution — the booking returns
      // to `vendor_complete` so the 48h auto-release window applies again.
      if (booking.status !== "disputed") return invalidTransition(booking, event);
      return ok({ status: "vendor_complete" });
    }
    case "resolve_release": {
      if (booking.status !== "disputed") return invalidTransition(booking, event);
      return ok({ status: "completed" });
    }
    case "resolve_refund": {
      if (booking.status !== "disputed") return invalidTransition(booking, event);
      return ok({ status: "refunded" });
    }
    case "refund_settled": {
      if (booking.status !== "cancelled" && booking.status !== "disputed") {
        return invalidTransition(booking, event);
      }
      return ok({ status: "refunded" });
    }
    case "reschedule_proposed": {
      if (
        booking.status !== "requested" &&
        booking.status !== "accepted" &&
        booking.status !== "confirmed"
      ) {
        return invalidTransition(booking, event);
      }
      return ok({ status: booking.status });
    }
    case "reschedule_confirmed": {
      if (
        booking.status !== "requested" &&
        booking.status !== "accepted" &&
        booking.status !== "confirmed"
      ) {
        return invalidTransition(booking, event);
      }
      return ok({ status: booking.status, scheduledAt: event.newScheduledAt });
    }
    case "admin_override": {
      return ok({ status: event.targetStatus });
    }
  }
}

/** Legal target statuses for each booking status (used by tests + UI gating). */
export const CANCELLABLE_STATUSES: readonly BookingStatus[] = [
  "requested",
  "accepted",
  "confirmed",
];

/** Statuses from which a reschedule can be proposed or confirmed. */
export const RESCHEDULABLE_STATUSES: readonly BookingStatus[] = [
  "requested",
  "accepted",
  "confirmed",
];

/** Booking statuses that occupy vendor time (mirror of the availability engine set). */
export const OCCUPYING_BOOKING_STATUSES: readonly BookingStatus[] = [
  "requested",
  "accepted",
  "confirmed",
  "in_progress",
  "vendor_complete",
];
