import { describe, expect, it, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

const { getCurrentIdentityMock, enforceRateLimitMock, generateObjectMock, findReviewByIdMock } =
  vi.hoisted(() => ({
    getCurrentIdentityMock: vi.fn(),
    enforceRateLimitMock: vi.fn(() => Promise.resolve(null)),
    generateObjectMock: vi.fn(),
    findReviewByIdMock: vi.fn(),
  }));

vi.mock("@/lib/auth", () => ({
  getCurrentIdentity: getCurrentIdentityMock,
}));

vi.mock("@/lib/api-guard", () => ({
  enforceRateLimit: enforceRateLimitMock,
}));

vi.mock("@servyn/db", () => ({
  getDb: () => ({}),
}));

vi.mock("@servyn/domain-reviews", () => ({
  createReviewsRepository: () => ({
    findReviewById: findReviewByIdMock,
  }),
}));

vi.mock("@servyn/ai", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@servyn/ai")>();
  return {
    ...actual,
    getLlmProvider: () => ({
      generateObject: generateObjectMock,
    }),
  };
});

import { POST } from "./route";

describe("POST /api/v1/vendor/ai/review-reply", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns 401 when unauthenticated", async () => {
    getCurrentIdentityMock.mockResolvedValue(null);
    const req = new NextRequest("http://localhost:3000/api/v1/vendor/ai/review-reply", {
      method: "POST",
      body: JSON.stringify({ reviewId: "rev_1" }),
    });
    const res = await POST(req);
    expect(res.status).toBe(401);
  });

  it("returns 404 when review does not belong to vendor", async () => {
    getCurrentIdentityMock.mockResolvedValue({
      impersonatedBy: null,
      identity: {
        user: { id: "usr_1" },
        vendorProfile: { id: "vp_1", businessName: "Crown Braids" },
      },
    });
    findReviewByIdMock.mockResolvedValue({ id: "rev_other", vendorId: "vp_other", rating: 5, body: "Hi" });

    const req = new NextRequest("http://localhost:3000/api/v1/vendor/ai/review-reply", {
      method: "POST",
      body: JSON.stringify({ reviewId: "rev_other" }),
    });
    const res = await POST(req);
    expect(res.status).toBe(404);
  });

  it("returns drafted review reply when owned by vendor", async () => {
    getCurrentIdentityMock.mockResolvedValue({
      impersonatedBy: null,
      identity: {
        user: { id: "usr_1" },
        vendorProfile: { id: "vp_1", businessName: "Crown Braids" },
      },
    });
    findReviewByIdMock.mockResolvedValue({ id: "rev_1", vendorId: "vp_1", rating: 5, body: "Amazing service!" });
    generateObjectMock.mockResolvedValue({
      object: {
        draftReply: "Thank you so much for your 5-star review!",
        keyPointsAddressed: ["Thanked customer"],
      },
      usage: { totalTokens: 90 },
    });

    const req = new NextRequest("http://localhost:3000/api/v1/vendor/ai/review-reply", {
      method: "POST",
      body: JSON.stringify({ reviewId: "rev_1", tone: "warm" }),
    });
    const res = await POST(req);
    expect(res.status).toBe(200);
    const json = (await res.json()) as { ok: boolean; data: { draftReply: string } };
    expect(json.ok).toBe(true);
    expect(json.data.draftReply).toContain("Thank you");
  });
});
