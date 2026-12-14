import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextResponse } from "next/server";

vi.mock("server-only", () => ({}));

const { mockRequireAdminApi, mockCreateAdminRepository } = vi.hoisted(() => ({
  mockRequireAdminApi: vi.fn(),
  mockCreateAdminRepository: vi.fn(),
}));

vi.mock("@/lib/admin-auth", () => ({
  requireAdminApi: mockRequireAdminApi,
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
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
  }),
}));

import { GET } from "./route";

describe("GET /api/v1/admin/reconciliation", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns gate response when admin authentication fails", async () => {
    mockRequireAdminApi.mockResolvedValue({
      ok: false,
      response: NextResponse.json({ ok: false, error: { code: "FORBIDDEN" } }, { status: 403 }),
    });

    const res = await GET();
    expect(res.status).toBe(403);
  });

  it("returns 200 with full reconciliation snapshot when authorized", async () => {
    mockRequireAdminApi.mockResolvedValue({ ok: true, userId: "admin-1" });
    mockCreateAdminRepository.mockReturnValue({
      findStuckPaymentsForReconciliation: vi.fn().mockResolvedValue([
        {
          id: "pay-1",
          bookingId: "bk-1",
          orderId: null,
          amountMinor: 2500,
          state: "processing",
          vendorName: "Nails by Ada",
          autoReleaseAt: null,
          createdAt: new Date("2026-12-13T09:00:00.000Z"),
          stripePaymentIntentId: "pi_1",
        },
      ]),
      findFailedWebhookEventsForReconciliation: vi.fn().mockResolvedValue([]),
      findBreachedDisputesForReconciliation: vi.fn().mockResolvedValue([]),
    });

    const res = await GET();
    const json = (await res.json()) as {
      ok: boolean;
      data: {
        totalIssues: number;
        stuckProcessingCount: number;
        stuckPayments: Array<{ id: string }>;
      };
    };

    expect(res.status).toBe(200);
    expect(json.ok).toBe(true);
    expect(json.data.totalIssues).toBe(1);
    expect(json.data.stuckProcessingCount).toBe(1);
    expect(json.data.stuckPayments).toHaveLength(1);
  });

  it("returns 500 with a descriptive message when repository throws", async () => {
    mockRequireAdminApi.mockResolvedValue({ ok: true, userId: "admin-1" });
    mockCreateAdminRepository.mockReturnValue({
      findStuckPaymentsForReconciliation: vi.fn().mockRejectedValue(new Error("DB down")),
      findFailedWebhookEventsForReconciliation: vi.fn().mockResolvedValue([]),
      findBreachedDisputesForReconciliation: vi.fn().mockResolvedValue([]),
    });

    const res = await GET();
    const json = (await res.json()) as {
      ok: boolean;
      error: { code: string; message: string };
    };

    expect(res.status).toBe(500);
    expect(json.ok).toBe(false);
    expect(json.error.code).toBe("INTERNAL_ERROR");
    expect(json.error.message).toBe("Unable to load reconciliation status. Please try again.");
  });
});
