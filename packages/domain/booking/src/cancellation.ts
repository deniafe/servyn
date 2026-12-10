import { money, type Money } from "@servyn/core";
import type { Booking, PolicyVersion } from "./repository";

export type CancellationKind = "vendor" | "customer" | "no_show";

const HOUR_MS = 60 * 60 * 1000;

/**
 * Refund percentage owed for a cancellation, evaluated against the
 * PolicyVersion the booking was made under (AD-09 / code-standard §9).
 * Vendor cancels → 100%. Customer: >48h → 100%, 24–48h → 50%, <24h → 0%.
 * No-show → the policy's noShowRefundPct.
 */
export function refundPct(
  booking: Booking,
  policy: PolicyVersion,
  cancelledAt: Date,
  kind: CancellationKind,
): number {
  const rules = policy.cancellationRules;
  if (kind === "vendor") return rules.vendorCancelPct;
  if (kind === "no_show") return policy.refundRules.noShowRefundPct;

  const hoursUntil = (booking.scheduledAt.getTime() - cancelledAt.getTime()) / HOUR_MS;
  if (hoursUntil > 48) return rules.customerMoreThan48hPct;
  if (hoursUntil >= 24) return rules.customer24to48hPct;
  return rules.customerLess24hPct;
}

/**
 * The exact refund owed on cancellation of this booking, in integer pence,
 * computed from the booking's pinned PolicyVersion. Pre-payment statuses
 * (requested/accepted) are refunded 0 because nothing was charged.
 */
export function computeRefund(
  booking: Booking,
  policy: PolicyVersion,
  cancelledAt: Date,
  kind: CancellationKind,
): Money {
  const isPrePayment = booking.status === "requested" || booking.status === "accepted";
  if (isPrePayment) return money(0);

  const pct = refundPct(booking, policy, cancelledAt, kind);
  // Integer pence, half-up rounding via the same bps helper used for fees.
  const bps = Math.round(pct * 100);
  const rounded = Math.floor((booking.grossPrice.amountMinor * bps + 5000) / 10000);
  return money(rounded);
}
