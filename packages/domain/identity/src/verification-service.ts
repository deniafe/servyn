import type { Verification, VendorProfile } from "./repository";

/**
 * The standard (non-childcare) required verification kinds.
 * Childcare enhanced adds dbs + qualification + reference — that is U21.
 */
export const STANDARD_REQUIRED_KINDS: readonly ("identity" | "business")[] = [
  "identity",
  "business",
] as const;

/**
 * Returns the required verification kinds for a given category trust tier.
 * Standard = identity + business.
 * Enhanced (childcare) = identity + business + dbs + qualification + reference — U21 scope.
 * U20 only deals with standard; this function is the single decision point.
 */
export function getRequiredKinds(
  trustTier: "standard" | "enhanced",
): Array<"identity" | "business" | "dbs" | "qualification" | "reference"> {
  if (trustTier === "enhanced") {
    // Enhanced path is U21; return standard for now so U20 doesn't break
    // when enhanced categories are encountered before U21 is built.
    return ["identity", "business", "dbs", "qualification", "reference"];
  }
  return ["identity", "business"];
}

/**
 * Returns the verification kinds that are missing (no row exists for that kind
 * OR the row is in a non-current state).
 */
export function getMissingKinds(
  verificationList: Verification[],
  required: Array<"identity" | "business" | "dbs" | "qualification" | "reference">,
): Array<"identity" | "business" | "dbs" | "qualification" | "reference"> {
  return required.filter((kind) => {
    const v = verificationList.find((x) => x.kind === kind);
    return !v || v.state === "unverified" || v.state === "rejected" || v.state === "expired";
  });
}

/**
 * Compute the rolled-up vendor_profiles.verification_status from individual verifications.
 *
 * Rules (evaluated in priority order):
 * - If any required verification is "rejected" → "rejected"
 * - If all required verifications are "verified" → "verified"
 * - If at least one is "pending" (and none rejected) → "pending"
 * - Otherwise → "unverified"
 */
export function computeRolledUpStatus(
  verificationList: Verification[],
  required: Array<"identity" | "business" | "dbs" | "qualification" | "reference">,
): "unverified" | "pending" | "verified" | "rejected" {
  const relevant = required.map((kind) => verificationList.find((v) => v.kind === kind));

  if (relevant.some((v) => v?.state === "rejected")) return "rejected";

  if (relevant.every((v) => v?.state === "verified")) return "verified";

  if (relevant.some((v) => v?.state === "pending")) return "pending";

  return "unverified";
}

/**
 * Returns true if the vendor's verifications allow a service listing to be published.
 * A listing may be published when verification_status is "verified".
 * When "unverified" or "pending" or "rejected" — blocked.
 *
 * Note: This guard applies to standard categories. The childcare enhanced guard
 * in U21 will additionally check DBS/qualification/reference before publish.
 */
export function canPublishListing(
  vendor: Pick<VendorProfile, "verificationStatus">,
): boolean {
  return vendor.verificationStatus === "verified";
}

/**
 * Childcare/enhanced-tier publish guard (U21).
 *
 * Returns true only when ALL of the following hold:
 *   - The vendor has explicitly accepted the safeguarding policy
 *   - All five enhanced kinds (identity, business, dbs, qualification, reference)
 *     are present and in "verified" state (none missing, rejected, or expired)
 *   - vendor.verificationStatus === "verified"
 *
 * The `childcare.enhanced` feature-flag kill switch is checked at the call site
 * (server action / API route), not here, so this function remains pure and testable.
 */
export function canPublishEnhancedListing(
  vendor: Pick<VendorProfile, "verificationStatus" | "safeguardingPolicyAcceptedAt">,
  verificationList: Verification[],
  now: Date = new Date(),
): boolean {
  if (!vendor.safeguardingPolicyAcceptedAt) return false;
  if (vendor.verificationStatus !== "verified") return false;
  const required = getRequiredKinds("enhanced");
  return required.every((kind) => {
    const v = verificationList.find((item) => item.kind === kind);
    if (!v || v.state !== "verified") return false;
    if (v.expiresOn !== null && v.expiresOn <= now) return false;
    return true;
  });
}

/**
 * Returns the verifications expiring within `withinDays` days (from `now`).
 * Used by the Inngest expiry-check function.
 */
export function getExpiringSoon(
  verificationList: Verification[],
  withinDays: number,
  now: Date,
): Verification[] {
  const cutoff = new Date(now.getTime() + withinDays * 24 * 60 * 60 * 1000);
  return verificationList.filter(
    (v) =>
      v.expiresOn !== null &&
      v.state === "verified" &&
      v.expiresOn <= cutoff &&
      v.expiresOn > now,
  );
}
