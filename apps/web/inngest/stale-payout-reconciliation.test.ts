import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("server-only", () => ({}));

const {
  mockLoggerInfo,
  mockLoggerWarn,
  mockSentryCaptureMessage,
  mockTransfersRetrieve,
  mockCreateAdminRepository,
} = vi.hoisted(() => ({
  mockLoggerInfo: vi.fn(),
  mockLoggerWarn: vi.fn(),
  mockSentryCaptureMessage: vi.fn(),
  mockTransfersRetrieve: vi.fn(),
  mockCreateAdminRepository: vi.fn(),
}));

vi.mock("@sentry/nextjs", () => ({
  captureMessage: mockSentryCaptureMessage,
}));

vi.mock("@servyn/db", () => ({
  getDb: vi.fn(() => ({})),
}));

vi.mock("@servyn/domain-admin", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@servyn/domain-admin")>();
  return {
    ...actual,
    createAdminRepository: mockCreateAdminRepository,
  };
});

vi.mock("@servyn/observability", () => ({
  createLogger: () => ({
    info: mockLoggerInfo,
    warn: mockLoggerWarn,
    error: vi.fn(),
  }),
}));

vi.mock("@/lib/stripe", () => ({
  getStripeClient: () => ({
    transfers: { retrieve: mockTransfersRetrieve },
  }),
}));

vi.mock("./client", () => ({
  inngest: {
    createFunction: vi.fn((_opts: unknown, _trigger: unknown, handler: unknown) => ({
      fn: handler,
    })),
  },
}));

import { stalePayoutReconciliation } from "./stale-payout-reconciliation";

type StepRunner = {
  run: <T>(name: string, fn: () => Promise<T>) => Promise<T>;
};

function makeStep(): StepRunner {
  return {
    run: async (_name, fn) => fn(),
  };
}

const handler = (
  stalePayoutReconciliation as unknown as {
    fn: (args: { step: StepRunner }) => Promise<Record<string, unknown>>;
  }
).fn;

describe("stalePayoutReconciliation", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env["STRIPE_SECRET_KEY"] = "sk_test_123";
  });

  it("logs info and does not alert Sentry when no issues are found", async () => {
    mockCreateAdminRepository.mockReturnValue({
      findStuckPaymentsForReconciliation: vi.fn().mockResolvedValue([]),
      findFailedWebhookEventsForReconciliation: vi.fn().mockResolvedValue([]),
      findRecentTransfersForReconciliation: vi.fn().mockResolvedValue([]),
      findBreachedDisputesForReconciliation: vi.fn().mockResolvedValue([]),
    });

    const res = await handler({ step: makeStep() });

    expect(res).toEqual({
      stuckPaymentsFound: 0,
      failedWebhooksFound: 0,
      transferDiscrepanciesFound: 0,
      breachedDisputesFound: 0,
      totalIssues: 0,
    });
    expect(mockLoggerInfo).toHaveBeenCalledWith(
      "stale_payout_reconciliation_clean",
      expect.objectContaining({ totalIssues: 0 }),
    );
    expect(mockSentryCaptureMessage).not.toHaveBeenCalled();
  });

  it("logs warnings and alerts Sentry on stuck payments, webhooks, transfer mismatch, and dispute breaches", async () => {
    mockCreateAdminRepository.mockReturnValue({
      findStuckPaymentsForReconciliation: vi.fn().mockResolvedValue([
        {
          id: "pay-1",
          bookingId: "bk-1",
          orderId: null,
          amountMinor: 5000,
          state: "processing",
          vendorName: "Braids Studio",
          autoReleaseAt: null,
          createdAt: new Date("2026-12-13T08:00:00.000Z"),
          stripePaymentIntentId: "pi_1",
          hasTransfer: false,
        },
      ]),
      findFailedWebhookEventsForReconciliation: vi.fn().mockResolvedValue([
        {
          id: "wh-1",
          provider: "stripe",
          eventId: "evt_1",
          type: "payment_intent.succeeded",
          payload: {},
          state: "failed",
          processedAt: null,
          createdAt: new Date("2026-12-13T09:00:00.000Z"),
        },
      ]),
      findRecentTransfersForReconciliation: vi.fn().mockResolvedValue([
        {
          id: "tr-1",
          paymentId: "pay-2",
          stripeTransferId: "tr_stripe_2",
          amountMinor: 4000,
          createdAt: new Date("2026-12-13T10:00:00.000Z"),
        },
      ]),
      findBreachedDisputesForReconciliation: vi.fn().mockResolvedValue([
        {
          id: "disp-1",
          bookingId: "bk-2",
          state: "open",
          openedAt: new Date("2026-12-10T08:00:00.000Z"),
        },
      ]),
    });

    mockTransfersRetrieve.mockResolvedValue({
      id: "tr_stripe_2",
      amount: 3500,
      reversed: false,
    });

    const res = await handler({ step: makeStep() });

    expect(res).toEqual({
      stuckPaymentsFound: 1,
      failedWebhooksFound: 1,
      transferDiscrepanciesFound: 1,
      breachedDisputesFound: 1,
      totalIssues: 4,
    });
    expect(mockLoggerWarn).toHaveBeenCalledWith(
      "stale_payout_reconciliation_issues_found",
      expect.objectContaining({ totalIssues: 4 }),
    );
    expect(mockSentryCaptureMessage).toHaveBeenCalledWith(
      "stale_payout_reconciliation_issues_found",
      expect.objectContaining({ level: "warning" }),
    );
  });

  it("skips Stripe transfer retrieval gracefully when STRIPE_SECRET_KEY is not configured", async () => {
    delete process.env["STRIPE_SECRET_KEY"];

    mockCreateAdminRepository.mockReturnValue({
      findStuckPaymentsForReconciliation: vi.fn().mockResolvedValue([]),
      findFailedWebhookEventsForReconciliation: vi.fn().mockResolvedValue([]),
      findRecentTransfersForReconciliation: vi.fn().mockResolvedValue([
        {
          id: "tr-1",
          paymentId: "pay-2",
          stripeTransferId: "tr_stripe_2",
          amountMinor: 4000,
          createdAt: new Date("2026-12-13T10:00:00.000Z"),
        },
      ]),
      findBreachedDisputesForReconciliation: vi.fn().mockResolvedValue([]),
    });

    const res = await handler({ step: makeStep() });

    expect(mockTransfersRetrieve).not.toHaveBeenCalled();
    expect(mockLoggerInfo).toHaveBeenCalledWith(
      "stripe_transfer_reconciliation_skipped_no_key",
      { transferCount: 1 },
    );
    expect(res["transferDiscrepanciesFound"]).toBe(0);
  });
});
