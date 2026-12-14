/**
 * U15 pure release-eligibility rules (no I/O — fully unit-testable).
 * The release service applies these against live DB state.
 */

export type ReleaseInput = {
  /** Payment state, or null when no payment row exists for the booking. */
  paymentState: string | null;
  /** An open or under-review dispute exists for the booking. */
  hasOpenDispute: boolean;
  /** Live booking status (`vendor_complete`, `completed`, `cancelled`, etc.). */
  bookingStatus: string;
  /** Which path is requesting the release. */
  basis: "completion_confirm" | "auto_48h";
};

export type ReleaseDecision =
  | { outcome: "no_payment" }
  | { outcome: "already_released" }
  | { outcome: "blocked_disputed" }
  | { outcome: "not_held" }
  | { outcome: "blocked_wrong_state"; state: string }
  | { outcome: "unavailable" }
  | { outcome: "eligible" };

export function evaluateRelease(input: ReleaseInput): ReleaseDecision {
  if (input.paymentState === null) return { outcome: "no_payment" };
  if (input.paymentState === "released") return { outcome: "already_released" };
  if (input.hasOpenDispute) return { outcome: "blocked_disputed" };

  const allowedBookingStatuses =
    input.basis === "auto_48h" ? ["vendor_complete"] : ["vendor_complete", "completed"];
  if (!allowedBookingStatuses.includes(input.bookingStatus)) {
    return { outcome: "blocked_wrong_state", state: input.bookingStatus };
  }

  if (input.paymentState !== "held" && input.paymentState !== "releasable") {
    return { outcome: "not_held" };
  }
  return { outcome: "eligible" };
}

/** Countdown label parts for the auto-release banner (pure). */
export function countdownParts(remainingMs: number): {
  hours: number;
  minutes: number;
  expired: boolean;
} {
  if (remainingMs <= 0) return { hours: 0, minutes: 0, expired: true };
  const totalMinutes = Math.floor(remainingMs / 60000);
  return {
    hours: Math.floor(totalMinutes / 60),
    minutes: totalMinutes % 60,
    expired: false,
  };
}

// ── Auto-release window (U15) ────────────────────────────────────────────────

const FORTY_EIGHT_HOURS_MS = 48 * 60 * 60 * 1000;
const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * The auto-release window in milliseconds for service bookings.
 *
 * Production: always 48 hours (env override ignored).
 * Dev / E2E / Preview: `SERVYN_AUTO_RELEASE_MS` env override when a positive
 *   integer; falls back to 48 hours when unset or invalid.
 */
export function autoReleaseWindowMs(): number {
  if (process.env["VERCEL_ENV"] === "production") return FORTY_EIGHT_HOURS_MS;
  const override = Number(process.env["SERVYN_AUTO_RELEASE_MS"]);
  if (Number.isFinite(override) && override > 0) return override;
  return FORTY_EIGHT_HOURS_MS;
}

/**
 * The auto-release window in milliseconds for delivered product orders.
 *
 * Production: always 7 days (env override ignored).
 * Dev / E2E / Preview: `SERVYN_ORDER_AUTO_RELEASE_MS` env override when a
 *   positive integer; falls back to 7 days when unset or invalid.
 */
export function orderAutoReleaseWindowMs(): number {
  if (process.env["VERCEL_ENV"] === "production") return SEVEN_DAYS_MS;
  const override = Number(process.env["SERVYN_ORDER_AUTO_RELEASE_MS"]);
  if (Number.isFinite(override) && override > 0) return override;
  return SEVEN_DAYS_MS;
}

/**
 * The half-window sleep duration for `step.sleep()`.
 *
 * Returns the string `"24h"` in production (deterministic, replay-safe).
 * In dev/E2E returns a millisecond-count string when the env override is set
 * (`"${ms}ms"`), so the Inngest dev runner can exercise the full flow quickly.
 */
export function halfWindowDuration(): string {
  if (process.env["VERCEL_ENV"] === "production") return "24h";
  const override = Number(process.env["SERVYN_AUTO_RELEASE_MS"]);
  if (Number.isFinite(override) && override > 0) {
    return `${Math.floor(override / 2)}ms`;
  }
  return "24h";
}
