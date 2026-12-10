"use server";

import { revalidatePath } from "next/cache";
import { getDb } from "@servyn/db";
import { asDisputeId, asUserId } from "@servyn/core";
import { createDisputesService } from "@servyn/domain-disputes";
import { requireAuth } from "@/lib/auth";

/**
 * Withdraw a dispute (customer only, state = "open").
 */
export async function withdrawDisputeAction(
  disputeId: string,
  bookingId: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const session = await requireAuth();
    const db = getDb();
    const svc = createDisputesService(db);
    await svc.withdrawDispute({
      disputeId: asDisputeId(disputeId),
      customerId: asUserId(session.identity.user.id as string),
    });
    revalidatePath(`/disputes`);
    revalidatePath(`/disputes/${disputeId}`);
    revalidatePath(`/bookings/${bookingId}`);
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Something went wrong." };
  }
}
