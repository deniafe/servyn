import { describe, expect, it, vi, beforeEach } from "vitest";
import { NextResponse } from "next/server";
import { AppError } from "@servyn/core";

const {
  requireAdminApiMock,
  getDbMock,
  getAdminKpiCountsMock,
  getAdminDashboardChartsDataMock,
  getLlmProviderMock,
  getRedisClientMock,
} = vi.hoisted(() => ({
  requireAdminApiMock: vi.fn(),
  getDbMock: vi.fn(() => ({})),
  getAdminKpiCountsMock: vi.fn(),
  getAdminDashboardChartsDataMock: vi.fn(),
  getLlmProviderMock: vi.fn(),
  getRedisClientMock: vi.fn(() => null),
}));

vi.mock("@/lib/admin-auth", () => ({
  requireAdminApi: requireAdminApiMock,
}));

vi.mock("@servyn/db", () => ({
  getDb: getDbMock,
}));

vi.mock("@servyn/domain-admin", () => ({
  createAdminRepository: () => ({
    getAdminKpiCounts: getAdminKpiCountsMock,
    getAdminDashboardChartsData: getAdminDashboardChartsDataMock,
  }),
}));

vi.mock("@/lib/redis", () => ({
  getRedisClient: getRedisClientMock,
}));

vi.mock("@servyn/ai", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@servyn/ai")>();
  return {
    ...actual,
    getLlmProvider: getLlmProviderMock,
  };
});

import { GET } from "./route";

describe("GET /api/v1/admin/ai/briefing", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getAdminKpiCountsMock.mockResolvedValue({
      openDisputes: 2,
      oldestOpenDisputeHours: 52,
      pendingVerifications: 3,
      openSafeguarding: 1,
      pendingReviews: 4,
      openSupportTickets: 5,
      paymentsHeldMinor: 15000,
      paymentsReleasedTodayMinor: 5000,
      openUserReports: 0,
    });
    getAdminDashboardChartsDataMock.mockResolvedValue({
      dailyTrend: [],
      queueBacklog: [],
      paymentFlow: [],
      onboardingFunnel: [],
    });
  });

  it("returns 403 when admin gate rejects", async () => {
    requireAdminApiMock.mockResolvedValue({
      ok: false,
      response: NextResponse.json({ ok: false }, { status: 403 }),
    });

    const res = await GET();
    expect(res.status).toBe(403);
  });

  it("falls back to RBAC-filtered deterministic briefing when Gemini is unavailable", async () => {
    requireAdminApiMock.mockResolvedValue({
      ok: true,
      session: {
        identity: {
          user: { id: "usr_1", isAdmin: true, adminRoles: ["support"] },
        },
      },
    });
    getLlmProviderMock.mockReturnValue({
      generateObject: vi.fn().mockRejectedValue(
        new AppError("LLM_UNAVAILABLE", "No key", 503),
      ),
    });

    const res = await GET();
    expect(res.status).toBe(200);
    const json = (await res.json()) as {
      ok: boolean;
      data: {
        source: string;
        actions: Array<{ area: string }>;
      };
    };
    expect(json.ok).toBe(true);
    expect(json.data.source).toBe("rule_based_fallback");
    // Support role only sees "support", never disputes/safety/verification
    expect(json.data.actions.map((a) => a.area)).toEqual(["support"]);
  });
});
