"use server";

import { revalidatePath } from "next/cache";
import { getDb } from "@servyn/db";
import { asDisputeId, asUserId, AppError, type PaymentId } from "@servyn/core";
import { createDisputesService } from "@servyn/domain-disputes";
import { createPaymentsRepository, transitionPayment, type PaymentState } from "@servyn/domain-payments";
import { requireAdminPermission } from "@/lib/auth";
import type { AdminResolveInput } from "@servyn/shared";
import { emitBookingEvent } from "@/lib/booking-events";

/**
 * Escalate a dispute open → under_review (admin only).
 */
export async function escalateDisputeAction(
  disputeId: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const gate = await requireAdminPermission("admin.disputes.resolve");
    if (!gate.allowed) return { ok: false, error: "Admin access required." };

    const db = getDb();
    const svc = createDisputesService(db);
    await svc.escalateDispute(asDisputeId(disputeId));
    revalidatePath(`/admin/disputes/${disputeId}`);
    revalidatePath("/admin/disputes");
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Something went wrong." };
  }
}

/**
 * Resolve a dispute (admin only).
 * Payment execution is wired via the executePayment callback.
 */
export async function resolveDisputeAction(
  disputeId: string,
  input: AdminResolveInput,
): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const gate = await requireAdminPermission("admin.disputes.resolve");
    if (!gate.allowed) return { ok: false, error: "Admin access required." };

    const db = getDb();

    async function executePayment(paymentInput: {
      outcome: "vendor_favour" | "customer_favour" | "partial";
      paymentId: string;
      amountMinor: number;
      vendorShareMinor: number;
      refundMinor: number;
      transferMinor: number;
    }): Promise<void> {
      const payRepo = createPaymentsRepository(db);
      const payment = await payRepo.findPaymentById(paymentInput.paymentId as PaymentId);
      if (!payment) throw new AppError("NOT_FOUND", "Payment not found.", 404);

      if (paymentInput.outcome === "vendor_favour") {
        const nextState = transitionPayment(payment.state as PaymentState, {
          type: "dispute_resolved_release",
        });
        await payRepo.updatePaymentState(paymentInput.paymentId as PaymentId, nextState, {
          releasedAt: new Date(),
          releaseBasis: "completion_confirm",
          autoReleaseAt: null,
        });
      } else {
        const nextState = transitionPayment(payment.state as PaymentState, {
          type: "dispute_resolved_refund",
        });
        await payRepo.updatePaymentState(paymentInput.paymentId as PaymentId, nextState);
      }
    }

    const svc = createDisputesService(db);
    const result = await svc.resolveDispute({
      disputeId: asDisputeId(disputeId),
      adminUserId: asUserId(gate.session.identity.user.id as string),
      outcome: input.outcome,
      refundMinor: input.refundMinor,
      reasonCode: input.reasonCode,
      adminNote: input.adminNote,
      executePayment,
    });

    await emitBookingEvent("dispute/resolved", {
      disputeId,
      bookingId: result.dispute.bookingId as string,
      outcome: input.outcome,
    });

    revalidatePath(`/admin/disputes/${disputeId}`);
    revalidatePath("/admin/disputes");
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Something went wrong." };
  }
}
