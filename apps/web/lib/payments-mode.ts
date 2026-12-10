import "server-only";
import { isKillSwitchOpen } from "@servyn/observability";

/**
 * U15 payment mode resolution (single source, shared by capture and release):
 *
 * - Real protected release: env kill switch `FEATURE_PAYMENTS_PROTECTED_RELEASE=true`
 *   AND a PostHog-enabled flag (checked at the API boundary where a user
 *   context exists). The env switch alone is the hard gate for background
 *   paths (Inngest) that have no user distinct-id.
 * - Test mode: `SERVYN_TEST_PAYMENTS=true`, non-production, real mode off.
 */

export function isRealProtectedReleaseEnabled(): boolean {
  return isKillSwitchOpen("payments.protected_release");
}

export function isTestPaymentsEnabled(): boolean {
  // Never available when real protected release is enabled or on Vercel production.
  if (isKillSwitchOpen("payments.protected_release")) return false;
  return (
    process.env["SERVYN_TEST_PAYMENTS"] === "true" &&
    process.env["VERCEL_ENV"] !== "production"
  );
}

export type PaymentMode = "real" | "test" | "unavailable";

export function resolveReleaseMode(): PaymentMode {
  if (isRealProtectedReleaseEnabled()) return "real";
  if (isTestPaymentsEnabled()) return "test";
  return "unavailable";
}
