import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest, NextResponse } from "next/server";

vi.mock("server-only", () => ({}));

const { mockRequireAdminApi, mockGetAnalyticsMetrics, mockFetchPostHogMetrics } = vi.hoisted(
  () => ({
    mockRequireAdminApi: vi.fn(),
    mockGetAnalyticsMetrics: vi.fn(),
    mockFetchPostHogMetrics: vi.fn(),
  }),
);

vi.mock("@/lib/admin-auth", () => ({
  requireAdminApi: mockRequireAdminApi,
}));

vi.mock("@/lib/analytics-posthog", () => ({
  fetchPostHogMetrics: mockFetchPostHogMetrics,
}));

vi.mock("@servyn/db", () => ({
  getDb: vi.fn(() => ({})),
}));

vi.mock("@servyn/domain-admin", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@servyn/domain-admin")>();
  return {
    ...actual,
    getAnalyticsMetrics: mockGetAnalyticsMetrics,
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

function makeReq(query: string): NextRequest {
  return new NextRequest(`http://localhost:3000/api/v1/admin/analytics/export${query}`);
}

describe("GET /api/v1/admin/analytics/export", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRequireAdminApi.mockResolvedValue({ ok: true, userId: "admin-1" });
    mockFetchPostHogMetrics.mockResolvedValue(null);
  });

  it("returns gate response when admin authentication fails", async () => {
    mockRequireAdminApi.mockResolvedValue({
      ok: false,
      response: NextResponse.json({ ok: false, error: { code: "FORBIDDEN" } }, { status: 403 }),
    });

    const res = await GET(makeReq("?tab=vendor_supply"));
    expect(res.status).toBe(403);
  });

  it("returns 400 for an invalid tab", async () => {
    const res = await GET(makeReq("?tab=not_a_tab"));
    expect(res.status).toBe(400);
    const body = (await res.json()) as { error?: { code?: string } };
    expect(body.error?.code).toBe("INVALID_TAB");
  });

  it("returns 400 when from or to date is malformed or contains header-injection chars", async () => {
    const res = await GET(makeReq('?tab=vendor_supply&from=2026-01-01"%0d%0aX-Injected:1'));
    expect(res.status).toBe(400);
    const body = (await res.json()) as { error?: { code?: string } };
    expect(body.error?.code).toBe("INVALID_DATE_RANGE");
  });

  it("returns 400 UNSUPPORTED for search_performance", async () => {
    const res = await GET(makeReq("?tab=search_performance"));
    expect(res.status).toBe(400);
    const body = (await res.json()) as { error?: { code?: string } };
    expect(body.error?.code).toBe("UNSUPPORTED");
  });

  it("streams CSV with safe Content-Disposition for valid vendor_supply request", async () => {
    mockGetAnalyticsMetrics.mockResolvedValue({
      tab: "vendor_supply",
      data: {
        totalVendors: 12,
        activeVendors: 9,
        profileCompletionRate: 75,
        categoryCoverage: 5,
        pendingVerifications: 2,
        suspendedVendors: 1,
      },
    });

    const res = await GET(makeReq("?tab=vendor_supply&from=2026-11-01&to=2026-12-01"));
    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Type")).toBe("text/csv; charset=utf-8");
    expect(res.headers.get("Content-Disposition")).toBe(
      'attachment; filename="servyn-analytics-vendor_supply-2026-11-01-2026-12-01.csv"',
    );
    const text = await res.text();
    expect(text).toContain("Total onboarded vendors,12");
    expect(text).toContain("Profile completion rate (%),75");
  });

  it("returns 500 without leaking raw error message when DB throws", async () => {
    mockGetAnalyticsMetrics.mockRejectedValue(
      new Error("password authentication failed for user postgres"),
    );

    const res = await GET(makeReq("?tab=vendor_supply&from=2026-11-01&to=2026-12-01"));
    expect(res.status).toBe(500);
    const body = (await res.json()) as { error?: { code?: string; message?: string } };
    expect(body.error?.code).toBe("EXPORT_FAILED");
    expect(body.error?.message).toBe("Failed to generate analytics export.");
    expect(body.error?.message).not.toContain("postgres");
  });
});
