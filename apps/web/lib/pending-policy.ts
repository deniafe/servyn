import "server-only";
import { asPolicyVersionId } from "@servyn/core";
import { getDb } from "@servyn/db";
import { createBookingRepository } from "@servyn/domain-booking";
import type { CurrentSessionIdentity } from "@/lib/auth";

export interface PendingPolicyVersion {
  id: string;
  version: string;
  effectiveFrom: string;
}

/**
 * Advisory policy-acceptance check for authenticated shell layouts (AD-38).
 * Returns the latest policy version requiring re-acceptance if the user has
 * not yet accepted it (or a newer version). Returns null during admin
 * impersonation (AD-33 read-only) or if the query fails.
 */
export async function getPendingPolicyForSession(
  session: CurrentSessionIdentity,
): Promise<PendingPolicyVersion | null> {
  if (session.impersonatedBy) {
    return null;
  }

  try {
    const bookingRepo = createBookingRepository(getDb());
    const latestRequired = await bookingRepo.findLatestReacceptancePolicyVersion();
    if (!latestRequired) {
      return null;
    }

    const acceptedId = session.identity.user.lastAcceptedPolicyVersionId;
    if (acceptedId === latestRequired.id) {
      return null;
    }

    if (acceptedId) {
      const acceptedVersion = await bookingRepo.findPolicyVersionById(
        asPolicyVersionId(acceptedId),
      );
      if (
        acceptedVersion &&
        acceptedVersion.effectiveFrom.getTime() >= latestRequired.effectiveFrom.getTime()
      ) {
        return null;
      }
    }

    return {
      id: latestRequired.id,
      version: latestRequired.version,
      effectiveFrom:
        latestRequired.effectiveFrom instanceof Date
          ? latestRequired.effectiveFrom.toISOString()
          : String(latestRequired.effectiveFrom),
    };
  } catch {
    // Advisory check — never block render on failure
    return null;
  }
}
