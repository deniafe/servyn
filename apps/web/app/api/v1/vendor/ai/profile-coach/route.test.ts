import { describe, expect, it, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";
import { AppError } from "@servyn/core";

const {
  getCurrentIdentityMock,
  getRedisClientMock,
  getLlmProviderMock,
  getVendorServiceListingStatsMock,
  getSellerProductListingStatsMock,
  hasVendorProfileMediaMock,
} = vi.hoisted(() => ({
  getCurrentIdentityMock: vi.fn(),
  getRedisClientMock: vi.fn(() => null),
  getLlmProviderMock: vi.fn(),
  getVendorServiceListingStatsMock: vi.fn(),
  getSellerProductListingStatsMock: vi.fn(),
  hasVendorProfileMediaMock: vi.fn(),
}));

vi.mock("@/lib/auth", () => ({
  getCurrentIdentity: getCurrentIdentityMock,
}));

vi.mock("@/lib/redis", () => ({
  getRedisClient: getRedisClientMock,
}));

vi.mock("@servyn/db", () => ({
  getDb: () => ({}),
}));

vi.mock("@servyn/domain-catalog", () => ({
  createCatalogRepository: () => ({
    getVendorServiceListingStats: getVendorServiceListingStatsMock,
  }),
  createProductRepository: () => ({
    getSellerProductListingStats: getSellerProductListingStatsMock,
  }),
}));

vi.mock("@servyn/domain-identity", () => ({
  createIdentityRepository: () => ({
    hasVendorProfileMedia: hasVendorProfileMediaMock,
  }),
}));

vi.mock("@servyn/ai", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@servyn/ai")>();
  return {
    ...actual,
    getLlmProvider: getLlmProviderMock,
  };
});

import { GET, POST } from "./route";
import { resetProfileCoachCooldowns } from "@/lib/profile-coach-cooldown";

describe("GET /api/v1/vendor/ai/profile-coach", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetProfileCoachCooldowns();
    getVendorServiceListingStatsMock.mockResolvedValue({
      activeCount: 1,
      draftCount: 0,
      minPriceMinor: 5000,
      maxPriceMinor: 5000,
      avgPriceMinor: 5000,
    });
    getSellerProductListingStatsMock.mockResolvedValue({
      activeCount: 1,
      draftCount: 0,
      minPriceMinor: 2500,
      maxPriceMinor: 2500,
      avgPriceMinor: 2500,
    });
    hasVendorProfileMediaMock.mockResolvedValue(false);
  });

  it("returns 403 when impersonated", async () => {
    getCurrentIdentityMock.mockResolvedValue({
      impersonatedBy: "adm_1",
      identity: {
        user: { id: "usr_1" },
        vendorProfile: { id: "vp_1", isSeller: false },
      },
    });

    const req = new NextRequest("http://localhost:3000/api/v1/vendor/ai/profile-coach?role=vendor");
    const res = await GET(req);
    expect(res.status).toBe(403);

    const postReq = new NextRequest("http://localhost:3000/api/v1/vendor/ai/profile-coach", {
      method: "POST",
      body: JSON.stringify({ role: "vendor" }),
    });
    const postRes = await POST(postReq);
    expect(postRes.status).toBe(403);
  });

  it("returns 403 when user has no vendor profile", async () => {
    getCurrentIdentityMock.mockResolvedValue({
      impersonatedBy: null,
      identity: { user: { id: "usr_1" }, vendorProfile: null },
    });

    const req = new NextRequest("http://localhost:3000/api/v1/vendor/ai/profile-coach?role=vendor");
    const res = await GET(req);
    expect(res.status).toBe(403);
  });

  it("returns deterministic rule_based_fallback when Gemini is unavailable", async () => {
    getCurrentIdentityMock.mockResolvedValue({
      impersonatedBy: null,
      identity: {
        user: { id: "usr_1" },
        vendorProfile: {
          id: "vp_1",
          businessName: "Crown Braids",
          description: null,
          verificationStatus: "unverified",
          stripeAccountId: null,
          connectPayoutsEnabled: true,
          isSeller: false,
        },
      },
    });
    getLlmProviderMock.mockReturnValue({
      generateObject: vi
        .fn()
        .mockRejectedValue(new AppError("LLM_UNAVAILABLE", "No key", 503)),
    });

    const req = new NextRequest("http://localhost:3000/api/v1/vendor/ai/profile-coach?role=vendor");
    const res = await GET(req);
    expect(res.status).toBe(200);
    const json = (await res.json()) as {
      ok: boolean;
      data: {
        source: string;
        score: number;
        recommendations: Array<{ title: string; href: string }>;
      };
    };
    expect(json.ok).toBe(true);
    expect(json.data.source).toBe("rule_based_fallback");
    expect(json.data.score).toBeLessThan(100);
    expect(json.data.recommendations.some((r) => r.title.includes("photo"))).toBe(true);
  });

  it("enforces a 60s in-memory cooldown on POST when Redis is unavailable", async () => {
    getRedisClientMock.mockReturnValue(null);
    getCurrentIdentityMock.mockResolvedValue({
      impersonatedBy: null,
      identity: {
        user: { id: "usr_cooldown" },
        vendorProfile: {
          id: "vp_1",
          businessName: "Crown Braids",
          description: null,
          verificationStatus: "verified",
          stripeAccountId: "acct_1",
          connectPayoutsEnabled: true,
          isSeller: false,
        },
      },
    });
    getLlmProviderMock.mockReturnValue({
      generateObject: vi
        .fn()
        .mockRejectedValue(new AppError("LLM_UNAVAILABLE", "No key", 503)),
    });

    const req1 = new NextRequest("http://localhost:3000/api/v1/vendor/ai/profile-coach", {
      method: "POST",
      body: JSON.stringify({ role: "vendor" }),
    });
    const res1 = await POST(req1);
    expect(res1.status).toBe(200);

    const req2 = new NextRequest("http://localhost:3000/api/v1/vendor/ai/profile-coach", {
      method: "POST",
      body: JSON.stringify({ role: "vendor" }),
    });
    const res2 = await POST(req2);
    expect(res2.status).toBe(429);
    const json2 = (await res2.json()) as { ok: boolean; error: { code: string } };
    expect(json2.ok).toBe(false);
    expect(json2.error.code).toBe("RATE_LIMITED");
  });
});
