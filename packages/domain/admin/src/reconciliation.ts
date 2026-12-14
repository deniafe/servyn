import type { AdminPaymentRow } from "./schema";

export interface ReconciliationStuckPayment extends AdminPaymentRow {
  hasTransfer?: boolean;
}

export interface TransferDiscrepancy {
  transferId: string;
  paymentId: string;
  stripeTransferId: string;
  expectedMinor: number;
  stripeAmountMinor: number | null;
  reason: "not_found" | "amount_mismatch" | "reversed" | "stripe_error";
}

export interface DisputeSlaBreachRow {
  id: string;
  bookingId: string;
  state: string;
  openedAt: Date | string;
}

export interface ReconciliationTransferRow {
  id: string;
  paymentId: string;
  stripeTransferId: string;
  amountMinor: number;
  createdAt: Date;
}

export interface ReconciliationSummary {
  stuckProcessingCount: number;
  paymentErrorCount: number;
  overdueAutoReleaseCount: number;
  stuckReleasableCount: number;
  missingTransferCount: number;
  transferDiscrepancyCount: number;
  failedWebhookCount: number;
  stuckWebhookCount: number;
  disputeSlaBreachCount: number;
  totalIssues: number;
  checkedAt: string;
}

export interface BuildReconciliationSummaryInput {
  stuckPayments: ReadonlyArray<Pick<ReconciliationStuckPayment, "state">>;
  failedWebhooks: ReadonlyArray<{ state: string }>;
  transferDiscrepancies?: ReadonlyArray<TransferDiscrepancy>;
  breachedDisputes?: ReadonlyArray<DisputeSlaBreachRow>;
  now?: Date;
}

/**
 * Aggregates stuck payments, webhook failures, Stripe transfer discrepancies,
 * and breached dispute SLAs into a single summary consumed by the Inngest
 * reconciliation job, the `/api/v1/admin/reconciliation` endpoint, and the
 * `/admin/payments` console.
 */
export function buildReconciliationSummary({
  stuckPayments,
  failedWebhooks,
  transferDiscrepancies = [],
  breachedDisputes = [],
  now = new Date(),
}: BuildReconciliationSummaryInput): ReconciliationSummary {
  let stuckProcessingCount = 0;
  let paymentErrorCount = 0;
  let overdueAutoReleaseCount = 0;
  let stuckReleasableCount = 0;
  let missingTransferCount = 0;

  for (const payment of stuckPayments) {
    switch (payment.state) {
      case "processing":
        stuckProcessingCount += 1;
        break;
      case "error":
        paymentErrorCount += 1;
        break;
      case "held":
        overdueAutoReleaseCount += 1;
        break;
      case "releasable":
        stuckReleasableCount += 1;
        break;
      case "released":
        missingTransferCount += 1;
        break;
      default:
        break;
    }
  }

  let failedWebhookCount = 0;
  let stuckWebhookCount = 0;

  for (const ev of failedWebhooks) {
    if (ev.state === "failed") {
      failedWebhookCount += 1;
    } else if (ev.state === "processing") {
      stuckWebhookCount += 1;
    }
  }

  const transferDiscrepancyCount = transferDiscrepancies.length;
  const disputeSlaBreachCount = breachedDisputes.length;

  const totalIssues =
    stuckProcessingCount +
    paymentErrorCount +
    overdueAutoReleaseCount +
    stuckReleasableCount +
    missingTransferCount +
    transferDiscrepancyCount +
    failedWebhookCount +
    stuckWebhookCount +
    disputeSlaBreachCount;

  return {
    stuckProcessingCount,
    paymentErrorCount,
    overdueAutoReleaseCount,
    stuckReleasableCount,
    missingTransferCount,
    transferDiscrepancyCount,
    failedWebhookCount,
    stuckWebhookCount,
    disputeSlaBreachCount,
    totalIssues,
    checkedAt: now.toISOString(),
  };
}
