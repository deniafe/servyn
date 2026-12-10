"use server";

import { revalidatePath } from "next/cache";
import { getDb } from "@servyn/db";
import { asDisputeId, asUserId } from "@servyn/core";
import { createDisputesService } from "@servyn/domain-disputes";
import { requireRole } from "@/lib/auth";

/**
 * Submit text evidence on a dispute (vendor).
 */
export async function submitVendorEvidenceAction(
  disputeId: string,
  body: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const gate = await requireRole("vendor", { requireMfa: true });
    if (!gate.allowed) return { ok: false, error: "Vendor role required." };

    const db = getDb();
    const svc = createDisputesService(db);
    await svc.submitEvidence({
      disputeId: asDisputeId(disputeId),
      submittedBy: asUserId(gate.session.identity.user.id as string),
      kind: "text",
      body,
    });
    revalidatePath(`/vendor/disputes/${disputeId}`);
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Something went wrong." };
  }
}
