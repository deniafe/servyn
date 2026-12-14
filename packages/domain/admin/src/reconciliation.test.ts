import { describe, it, expect } from "vitest";
import { buildReconciliationSummary } from "./reconciliation";

describe("buildReconciliationSummary", () => {
  it("returns zero counts and healthy totalIssues when all inputs are empty", () => {
    const fixedNow = new Date("2026-12-13T12:00:00.000Z");
    const summary = buildReconciliationSummary({
      stuckPayments: [],
      failedWebhooks: [],
      transferDiscrepancies: [],
      breachedDisputes: [],
      now: fixedNow,
    });

    expect(summary).toEqual({
      stuckProcessingCount: 0,
      paymentErrorCount: 0,
      overdueAutoReleaseCount: 0,
      stuckReleasableCount: 0,
      missingTransferCount: 0,
      transferDiscrepancyCount: 0,
      failedWebhookCount: 0,
      stuckWebhookCount: 0,
      disputeSlaBreachCount: 0,
      totalIssues: 0,
      checkedAt: "2026-12-13T12:00:00.000Z",
    });
  });

  it("categorises every payment, webhook, transfer, and dispute bucket accurately", () => {
    const summary = buildReconciliationSummary({
      stuckPayments: [
        { state: "processing" },
        { state: "processing" },
        { state: "error" },
        { state: "held" },
        { state: "releasable" },
        { state: "released" },
      ],
      failedWebhooks: [
        { state: "failed" },
        { state: "failed" },
        { state: "processing" },
        { state: "processed" }, // ignored if passed
      ],
      transferDiscrepancies: [
        {
          transferId: "tr-1",
          paymentId: "pay-1",
          stripeTransferId: "tr_stripe_1",
          expectedMinor: 2500,
          stripeAmountMinor: 2000,
          reason: "amount_mismatch",
        },
      ],
      breachedDisputes: [
        {
          id: "disp-1",
          bookingId: "bk-1",
          state: "open",
          openedAt: new Date("2026-12-10T10:00:00.000Z"),
        },
        {
          id: "disp-2",
          bookingId: "bk-2",
          state: "under_review",
          openedAt: new Date("2026-12-10T11:00:00.000Z"),
        },
      ],
    });

    expect(summary.stuckProcessingCount).toBe(2);
    expect(summary.paymentErrorCount).toBe(1);
    expect(summary.overdueAutoReleaseCount).toBe(1);
    expect(summary.stuckReleasableCount).toBe(1);
    expect(summary.missingTransferCount).toBe(1);
    expect(summary.transferDiscrepancyCount).toBe(1);
    expect(summary.failedWebhookCount).toBe(2);
    expect(summary.stuckWebhookCount).toBe(1);
    expect(summary.disputeSlaBreachCount).toBe(2);
    expect(summary.totalIssues).toBe(12);
  });
});
