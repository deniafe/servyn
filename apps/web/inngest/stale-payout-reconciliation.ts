import "server-only";
import * as Sentry from "@sentry/nextjs";
import { getDb } from "@servyn/db";
import {
  buildReconciliationSummary,
  createAdminRepository,
  type TransferDiscrepancy,
} from "@servyn/domain-admin";
import { createLogger } from "@servyn/observability";
import { getStripeClient } from "@/lib/stripe";
import { inngest } from "./client";

const logger = createLogger({ service: "web", module: "inngest.stale-payout-reconciliation" });

function isStripeNotFound(err: unknown): boolean {
  if (typeof err === "object" && err !== null && "statusCode" in err) {
    return (err as { statusCode?: unknown }).statusCode === 404;
  }
  return false;
}

/**
 * U30 — Inngest scheduled reconciliation function.
 *
 * Runs every 4 hours. Checks for:
 *   1. Stuck / errored / missing-transfer payments.
 *   2. Failed or stuck Stripe webhook events.
 *   3. Stripe Transfer discrepancies (missing, amount mismatch, reversed) over the last 24h.
 *   4. Unresolved disputes whose opened_at exceeds the 48h SLA.
 *
 * All findings are written to the structured logger and surfaced to Sentry
 * via `Sentry.captureMessage(..., { level: "warning" })`. This function does
 * NOT mutate payment state — a human admin actions stuck payments via `/admin/payments`.
 */
export const stalePayoutReconciliation = inngest.createFunction(
  {
    id: "ops.stale-payout-reconciliation",
    name: "Ops: stale payout reconciliation (every 4h)",
  },
  { cron: "0 */4 * * *" },
  async ({ step }) => {
    // ── Step 1: find stuck / errored / missing-transfer payments ─────────────
    const stuckPayments = await step.run("find-stuck-payments", async () => {
      const repo = createAdminRepository(getDb());
      return repo.findStuckPaymentsForReconciliation();
    });

    // ── Step 2: find failed / stuck Stripe webhook events ────────────────────
    const failedWebhooks = await step.run("find-failed-webhook-events", async () => {
      const repo = createAdminRepository(getDb());
      return repo.findFailedWebhookEventsForReconciliation(60, "stripe");
    });

    // ── Step 3: reconcile recent Transfer rows against Stripe ────────────────
    const transferDiscrepancies = await step.run("reconcile-stripe-transfers", async () => {
      const repo = createAdminRepository(getDb());
      const recentTransfers = await repo.findRecentTransfersForReconciliation(24);
      if (recentTransfers.length === 0) {
        return [] as TransferDiscrepancy[];
      }

      if (!process.env["STRIPE_SECRET_KEY"]) {
        logger.info("stripe_transfer_reconciliation_skipped_no_key", {
          transferCount: recentTransfers.length,
        });
        return [] as TransferDiscrepancy[];
      }

      const stripe = getStripeClient();
      const discrepancies: TransferDiscrepancy[] = [];

      for (const transfer of recentTransfers) {
        try {
          const stripeTransfer = await stripe.transfers.retrieve(transfer.stripeTransferId);
          if (stripeTransfer.amount !== transfer.amountMinor) {
            discrepancies.push({
              transferId: transfer.id,
              paymentId: transfer.paymentId,
              stripeTransferId: transfer.stripeTransferId,
              expectedMinor: transfer.amountMinor,
              stripeAmountMinor: stripeTransfer.amount,
              reason: "amount_mismatch",
            });
          } else if (stripeTransfer.reversed) {
            discrepancies.push({
              transferId: transfer.id,
              paymentId: transfer.paymentId,
              stripeTransferId: transfer.stripeTransferId,
              expectedMinor: transfer.amountMinor,
              stripeAmountMinor: stripeTransfer.amount,
              reason: "reversed",
            });
          }
        } catch (err) {
          discrepancies.push({
            transferId: transfer.id,
            paymentId: transfer.paymentId,
            stripeTransferId: transfer.stripeTransferId,
            expectedMinor: transfer.amountMinor,
            stripeAmountMinor: null,
            reason: isStripeNotFound(err) ? "not_found" : "stripe_error",
          });
        }
      }

      return discrepancies;
    });

    // ── Step 4: find unresolved disputes past the 48h SLA ────────────────────
    const breachedDisputes = await step.run("find-dispute-sla-breaches", async () => {
      const repo = createAdminRepository(getDb());
      return repo.findBreachedDisputesForReconciliation(48);
    });

    // ── Step 5: log findings & alert Sentry ──────────────────────────────────
    const summary = await step.run("log-and-alert-findings", async () => {
      const result = buildReconciliationSummary({
        stuckPayments,
        failedWebhooks,
        transferDiscrepancies,
        breachedDisputes,
      });

      if (result.totalIssues === 0) {
        logger.info("stale_payout_reconciliation_clean", { ...result });
        return result;
      }

      logger.warn("stale_payout_reconciliation_issues_found", { ...result });

      for (const p of stuckPayments) {
        logger.warn("stale_payment_issue", {
          paymentId: p.id,
          state: p.state,
          amountMinor: p.amountMinor,
          createdAt: String(p.createdAt),
          autoReleaseAt: p.autoReleaseAt ? String(p.autoReleaseAt) : null,
          stripePaymentIntentId: p.stripePaymentIntentId,
          vendorName: p.vendorName,
          hasTransfer: p.hasTransfer ?? null,
        });
      }

      for (const ev of failedWebhooks) {
        logger.warn("stale_webhook_event_issue", {
          webhookEventId: ev.id,
          eventId: ev.eventId,
          type: ev.type,
          state: ev.state,
          provider: ev.provider,
          createdAt: String(ev.createdAt),
        });
      }

      for (const d of transferDiscrepancies) {
        logger.warn("stripe_transfer_discrepancy", {
          transferId: d.transferId,
          paymentId: d.paymentId,
          stripeTransferId: d.stripeTransferId,
          expectedMinor: d.expectedMinor,
          stripeAmountMinor: d.stripeAmountMinor,
          reason: d.reason,
        });
      }

      for (const dispute of breachedDisputes) {
        logger.warn("dispute_sla_breach_detected", {
          disputeId: dispute.id,
          bookingId: dispute.bookingId,
          state: dispute.state,
          openedAt: String(dispute.openedAt),
        });
      }

      Sentry.captureMessage("stale_payout_reconciliation_issues_found", {
        level: "warning",
        extra: { ...result },
      });

      return result;
    });

    return {
      stuckPaymentsFound: stuckPayments.length,
      failedWebhooksFound: failedWebhooks.length,
      transferDiscrepanciesFound: transferDiscrepancies.length,
      breachedDisputesFound: breachedDisputes.length,
      totalIssues: summary.totalIssues,
    };
  },
);
