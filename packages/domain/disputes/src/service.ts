import "server-only";
import { AppError, type UserId } from "@servyn/core";
import type { DbExecutor } from "@servyn/db";
import { createDisputesRepository, type Dispute, type Evidence, type DisputesRepository } from "./repository";
import type { DisputeId } from "@servyn/core";

// ── Input / output types ──────────────────────────────────────────────────────

export interface SubmitEvidenceInput {
  disputeId: DisputeId;
  submittedBy: UserId;
  kind: "image" | "document" | "text" | "video";
  body?: string;
  objectKey?: string;
}

export interface WithdrawInput {
  disputeId: DisputeId;
  customerId: UserId;
  /** Called by the service to revert the payment FSM back to `held`. Injected by the web layer. */
  revertPaymentToHeld?: (bookingId: string) => Promise<void>;
}

export interface ResolveInput {
  disputeId: DisputeId;
  adminUserId: UserId;
  outcome: "vendor_favour" | "customer_favour" | "partial";
  /** Required when outcome = "partial". Pence integer ≥ 1. */
  refundMinor?: number;
  reasonCode: string;
  adminNote?: string;
  /**
   * Called BEFORE dispute state is committed, with the final amounts.
   * Injected by the web layer (route handler) which owns Stripe/payments.
   * If this throws, the dispute state is NOT committed.
   */
  executePayment: (input: {
    outcome: "vendor_favour" | "customer_favour" | "partial";
    paymentId: string;
    amountMinor: number;
    vendorShareMinor: number;
    refundMinor: number;
    transferMinor: number;
  }) => Promise<void>;
}

export interface ResolveOutcome {
  dispute: Dispute;
  refundMinor: number;
  transferMinor: number;
  /** U16: id of the `audit_log` row written for this resolution. */
  auditLogId: string;
}

// ── Service factory ───────────────────────────────────────────────────────────

/**
 * U16 disputes service.
 *
 * Owns ONLY dispute-domain state changes (dispute rows, evidence, audit log).
 * Payment FSM transitions are delegated to injected callbacks (`executePayment`,
 * `revertPaymentToHeld`) so this package stays within its boundary
 * (no cross-import of sibling domain packages).
 */
export function createDisputesService(dbOrRepo: DbExecutor | DisputesRepository) {
  const repo = "insertDispute" in dbOrRepo
    ? (dbOrRepo)
    : createDisputesRepository(dbOrRepo);

  return {
    // ── Evidence ─────────────────────────────────────────────────────────────

    async submitEvidence(input: SubmitEvidenceInput): Promise<Evidence> {
      const dispute = await repo.findDisputeById(input.disputeId);
      if (!dispute) throw new AppError("NOT_FOUND", "Dispute not found.", 404);

      if (
        dispute.state === "resolved_customer" ||
        dispute.state === "resolved_vendor" ||
        dispute.state === "closed"
      ) {
        throw new AppError(
          "CONFLICT",
          "Evidence cannot be submitted to a resolved or closed dispute.",
          409,
        );
      }

      if (!input.body && !input.objectKey) {
        throw new AppError(
          "VALIDATION_ERROR",
          "Evidence must include either a text body or a file.",
          422,
        );
      }
      if (input.kind === "text" && !input.body?.trim()) {
        throw new AppError(
          "VALIDATION_ERROR",
          "Text evidence requires a body.",
          422,
        );
      }
      if (input.kind !== "text" && !input.objectKey) {
        throw new AppError(
          "VALIDATION_ERROR",
          "File evidence requires an uploaded object key.",
          422,
        );
      }

      return repo.insertEvidence({
        disputeId: input.disputeId,
        submittedBy: input.submittedBy,
        kind: input.kind,
        body: input.body ?? null,
        objectKey: input.objectKey ?? null,
      });
    },

    // ── Withdraw ─────────────────────────────────────────────────────────────

    async withdrawDispute(input: WithdrawInput): Promise<Dispute> {
      const dispute = await repo.findDisputeById(input.disputeId);
      if (!dispute) throw new AppError("NOT_FOUND", "Dispute not found.", 404);

      if ((dispute.openedBy as string) !== (input.customerId as string)) {
        throw new AppError(
          "FORBIDDEN",
          "Only the customer who opened this dispute can withdraw it.",
          403,
        );
      }

      if (dispute.state !== "open") {
        throw new AppError(
          "CONFLICT",
          "Disputes can only be withdrawn while in the open state.",
          409,
        );
      }

      // Revert payment FSM via injected callback (optional — no-ops if not provided)
      if (input.revertPaymentToHeld) {
        await input.revertPaymentToHeld(dispute.bookingId);
      }

      return repo.updateDisputeState(input.disputeId, "closed", {
        resolvedAt: new Date(),
        reasonCode: "withdrawn_by_customer",
      });
    },

    // ── Escalate ─────────────────────────────────────────────────────────────

    async escalateDispute(id: DisputeId): Promise<Dispute> {
      const dispute = await repo.findDisputeById(id);
      if (!dispute) throw new AppError("NOT_FOUND", "Dispute not found.", 404);

      if (dispute.state !== "open") {
        throw new AppError(
          "CONFLICT",
          "Only open disputes can be escalated to under_review.",
          409,
        );
      }

      return repo.updateDisputeState(id, "under_review");
    },

    // ── Resolve ──────────────────────────────────────────────────────────────

    async resolveDispute(input: ResolveInput): Promise<ResolveOutcome> {
      const dispute = await repo.findDisputeById(input.disputeId);
      if (!dispute) throw new AppError("NOT_FOUND", "Dispute not found.", 404);

      if (
        dispute.state === "resolved_customer" ||
        dispute.state === "resolved_vendor" ||
        dispute.state === "closed"
      ) {
        throw new AppError("CONFLICT", "This dispute is already resolved.", 409);
      }

      let refundMinor = 0;
      let transferMinor = 0;

      // We need the payment info to compute amounts — load via the injected
      // "get payment info" query. For now we look it up from the booking via
      // the repository's admin detail query.
      const detail = await repo.findDisputeDetailForAdmin(input.disputeId);
      if (!detail) throw new AppError("NOT_FOUND", "Could not load dispute detail.", 404);
      if (!detail.payment) throw new AppError("CONFLICT", "No payment found for this dispute.", 409);

      const { payment } = detail;
      if (payment.state !== "disputed" && payment.state !== "under_review") {
        throw new AppError(
          "CONFLICT",
          `Payment is in state '${payment.state}' and cannot be resolved via dispute.`,
          409,
        );
      }

      if (input.outcome === "vendor_favour") {
        transferMinor = payment.vendorShareMinor;
      } else if (input.outcome === "customer_favour") {
        refundMinor = payment.amountMinor;
      } else {
        // partial
        if (!input.refundMinor || input.refundMinor < 1) {
          throw new AppError(
            "VALIDATION_ERROR",
            "Partial resolution requires a refundMinor amount of at least 1 pence.",
            422,
          );
        }
        refundMinor = Math.min(input.refundMinor, payment.amountMinor);
        transferMinor = Math.max(0, payment.vendorShareMinor - refundMinor);
      }

      // Delegate payment execution to the caller (web layer)
      await input.executePayment({
        outcome: input.outcome,
        paymentId: payment.id,
        amountMinor: payment.amountMinor,
        vendorShareMinor: payment.vendorShareMinor,
        refundMinor,
        transferMinor,
      });

      const disputeState =
        input.outcome === "vendor_favour"
          ? ("resolved_vendor" as const)
          : ("resolved_customer" as const);

      const [resolved, auditLogId] = await Promise.all([
        repo.updateDisputeState(input.disputeId, disputeState, {
          resolvedAt: new Date(),
          reasonCode: input.reasonCode,
          ...(input.adminNote !== undefined ? { adminNote: input.adminNote } : {}),
          resolvedBy: input.adminUserId,
          refundMinor,
          transferMinor,
        }),
        repo.insertAuditLog({
          actorId: input.adminUserId,
          action: "dispute.resolved",
          resourceType: "dispute",
          resourceId: input.disputeId,
          metadata: {
            outcome: input.outcome,
            reasonCode: input.reasonCode,
            refundMinor,
            transferMinor,
            paymentId: payment.id,
          },
        }),
      ]);

      return { dispute: resolved, refundMinor, transferMinor, auditLogId };
    },
  };
}

export type DisputesServiceInstance = ReturnType<typeof createDisputesService>;
