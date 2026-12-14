import { describe, it, expect, vi, beforeEach } from "vitest";
import type { NextRequest } from "next/server";

vi.mock("server-only", () => ({}));

const mockGetCurrentIdentity = vi.fn();
vi.mock("@/lib/auth", () => ({
  getCurrentIdentity: (...args: unknown[]) => mockGetCurrentIdentity(...args),
  ACTIVE_ROLE_COOKIE: "sv_active_role",
}));

const mockEnforceRateLimit = vi.fn();
vi.mock("@/lib/api-guard", () => ({
  enforceRateLimit: (...args: unknown[]) => mockEnforceRateLimit(...args),
  createApiLogger: () => ({ info: vi.fn(), warn: vi.fn(), error: vi.fn() }),
}));

const mockGetFeeConfigFromDb = vi.fn();
vi.mock("@/lib/fee-config", () => ({
  getFeeConfigFromDb: (...args: unknown[]) => mockGetFeeConfigFromDb(...args),
}));

vi.mock("@servyn/domain-admin", () => ({
  createAdminRepository: () => ({}),
}));

const mockBecomeSeller = vi.fn();
const mockResolveRoles = vi.fn();
const mockFindVendorInvitationByToken = vi.fn();
const mockClaimVendorInvitation = vi.fn();
const mockCreateSellerApprovalRequest = vi.fn();

vi.mock("@servyn/domain-identity", () => ({
  BecomeSellerInputSchema: {
    and: () => ({
      safeParse: (data: unknown) => {
        if (typeof data !== "object" || data === null) return { success: false };
        return { success: true, data };
      },
    }),
  },
  becomeSeller: (...args: unknown[]) => mockBecomeSeller(...args),
  createIdentityRepository: () => ({
    findVendorInvitationByToken: (...args: unknown[]) => mockFindVendorInvitationByToken(...args),
    claimVendorInvitation: (...args: unknown[]) => mockClaimVendorInvitation(...args),
    createSellerApprovalRequest: (...args: unknown[]) => mockCreateSellerApprovalRequest(...args),
  }),
  resolveRoles: (...args: unknown[]) => mockResolveRoles(...args),
}));

vi.mock("@servyn/db", () => ({
  getDb: () => ({
    insert: () => ({ values: vi.fn().mockResolvedValue(undefined) }),
  }),
  auditLog: Symbol("auditLog"),
}));

vi.mock("@servyn/core", () => ({
  asUserId: (id: string) => id,
  newUlid: () => "01JTESTULID0000",
}));

vi.mock("next/headers", () => ({
  cookies: async () => ({
    set: vi.fn(),
  }),
}));

function makeReq(body: unknown = {}): NextRequest {
  return new Request("http://localhost/api/v1/me/become-seller", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  }) as unknown as NextRequest;
}

function makeSession(overrides: Record<string, unknown> = {}) {
  return {
    clerkUserId: "clerk_1",
    hasMfa: false,
    activeRole: "customer",
    identity: {
      user: { id: "01JUSER001", status: "active" },
      roles: ["customer"],
      customerProfile: { displayName: "Test User" },
      vendorProfile: null,
    },
    ...overrides,
  };
}

import { generateInviteToken } from "@/lib/invite-token";
import { POST } from "./route";

const TEST_SECRET = "test-secret-32-chars-padding-here";

describe("POST /api/v1/me/become-seller", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("INVITE_TOKEN_SECRET", TEST_SECRET);
    mockEnforceRateLimit.mockResolvedValue(null);
    mockBecomeSeller.mockResolvedValue({ id: "01JVEND001", isSeller: true });
    mockResolveRoles.mockReturnValue(["customer", "seller"]);
    mockClaimVendorInvitation.mockResolvedValue(true);
    mockCreateSellerApprovalRequest.mockResolvedValue(undefined);
  });

  it("returns 401 when unauthenticated", async () => {
    mockGetCurrentIdentity.mockResolvedValue(null);
    const res = await POST(makeReq());
    expect(res.status).toBe(401);
    const json = await res.json();
    expect(json.error.code).toBe("UNAUTHORIZED");
  });

  it("returns 200 when sellerOnboardingMode is open with no token", async () => {
    mockGetCurrentIdentity.mockResolvedValue(makeSession());
    mockGetFeeConfigFromDb.mockResolvedValue({
      model: "taken_out",
      pctBps: 1000,
      sellerOnboardingMode: "open",
    });

    const res = await POST(makeReq({ businessName: "Test Seller" }));
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.ok).toBe(true);
  });

  it("returns 403 SELLER_ONBOARDING_RESTRICTED when invite_only and no token", async () => {
    mockGetCurrentIdentity.mockResolvedValue(makeSession());
    mockGetFeeConfigFromDb.mockResolvedValue({
      model: "taken_out",
      pctBps: 1000,
      sellerOnboardingMode: "invite_only",
    });

    const res = await POST(makeReq({ businessName: "Test Seller" }));
    expect(res.status).toBe(403);
    const json = await res.json();
    expect(json.error.code).toBe("SELLER_ONBOARDING_RESTRICTED");
  });

  it("returns 403 SELLER_ONBOARDING_RESTRICTED and queues approval when approval_only", async () => {
    mockGetCurrentIdentity.mockResolvedValue(makeSession());
    mockGetFeeConfigFromDb.mockResolvedValue({
      model: "taken_out",
      pctBps: 1000,
      sellerOnboardingMode: "approval_only",
    });

    const token = await generateInviteToken(
      {
        intent: "seller",
        invitationId: "01JINV001",
        adminId: "01JADMIN001",
        createdAt: Date.now(),
        expiresAt: Date.now() + 86_400_000,
      },
      TEST_SECRET,
    );

    const res = await POST(makeReq({ businessName: "Test Seller", inviteToken: token }));
    expect(res.status).toBe(403);
    const json = await res.json();
    expect(json.error.code).toBe("SELLER_ONBOARDING_RESTRICTED");
    expect(mockCreateSellerApprovalRequest).toHaveBeenCalledWith("01JUSER001", "Test Seller");
  });

  it("returns 403 when invite_only and an invalid token is provided", async () => {
    mockGetCurrentIdentity.mockResolvedValue(makeSession());
    mockGetFeeConfigFromDb.mockResolvedValue({
      model: "taken_out",
      pctBps: 1000,
      sellerOnboardingMode: "invite_only",
    });

    const res = await POST(makeReq({ businessName: "Test Seller", inviteToken: "invalid.token" }));
    expect(res.status).toBe(403);
    const json = await res.json();
    expect(json.error.code).toBe("SELLER_ONBOARDING_RESTRICTED");
  });

  it("returns 403 when invite_only and token is expired", async () => {
    mockGetCurrentIdentity.mockResolvedValue(makeSession());
    mockGetFeeConfigFromDb.mockResolvedValue({
      model: "taken_out",
      pctBps: 1000,
      sellerOnboardingMode: "invite_only",
    });

    const expiredToken = await generateInviteToken(
      {
        intent: "seller",
        invitationId: "01JINV002",
        adminId: "01JADMIN001",
        createdAt: Date.now() - 10_000,
        expiresAt: Date.now() - 1_000,
      },
      TEST_SECRET,
    );

    const res = await POST(makeReq({ businessName: "Test Seller", inviteToken: expiredToken }));
    expect(res.status).toBe(403);
    const json = await res.json();
    expect(json.error.code).toBe("SELLER_ONBOARDING_RESTRICTED");
  });

  it("returns 403 when invite_only and DB invitation is already claimed", async () => {
    mockGetCurrentIdentity.mockResolvedValue(makeSession());
    mockGetFeeConfigFromDb.mockResolvedValue({
      model: "taken_out",
      pctBps: 1000,
      sellerOnboardingMode: "invite_only",
    });

    const validToken = await generateInviteToken(
      {
        intent: "seller",
        invitationId: "01JINV003",
        adminId: "01JADMIN001",
        createdAt: Date.now(),
        expiresAt: Date.now() + 86_400_000,
      },
      TEST_SECRET,
    );

    mockFindVendorInvitationByToken.mockResolvedValue({
      id: "01JINV003",
      token: validToken,
      status: "claimed",
      expiresAt: new Date(Date.now() + 86_400_000),
      claimedVendorId: "01JVEND999",
    });

    const res = await POST(makeReq({ businessName: "Test Seller", inviteToken: validToken }));
    expect(res.status).toBe(403);
    const json = await res.json();
    expect(json.error.code).toBe("SELLER_ONBOARDING_RESTRICTED");
    expect(mockClaimVendorInvitation).not.toHaveBeenCalled();
  });

  it("returns 200 and claims invitation when invite_only and valid pending token provided", async () => {
    mockGetCurrentIdentity.mockResolvedValue(makeSession());
    mockGetFeeConfigFromDb.mockResolvedValue({
      model: "taken_out",
      pctBps: 1000,
      sellerOnboardingMode: "invite_only",
    });

    const validToken = await generateInviteToken(
      {
        intent: "seller",
        invitationId: "01JINV004",
        adminId: "01JADMIN001",
        createdAt: Date.now(),
        expiresAt: Date.now() + 86_400_000,
      },
      TEST_SECRET,
    );

    mockFindVendorInvitationByToken.mockResolvedValue({
      id: "01JINV004",
      token: validToken,
      status: "pending",
      expiresAt: new Date(Date.now() + 86_400_000),
      claimedVendorId: null,
    });

    const res = await POST(makeReq({ businessName: "Test Seller", inviteToken: validToken }));
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.ok).toBe(true);
    expect(mockClaimVendorInvitation).toHaveBeenCalledWith("01JINV004", "01JVEND001");
  });

  it("fails closed with 500 when INVITE_TOKEN_SECRET is unset in invite_only mode", async () => {
    vi.stubEnv("INVITE_TOKEN_SECRET", "");
    mockGetCurrentIdentity.mockResolvedValue(makeSession());
    mockGetFeeConfigFromDb.mockResolvedValue({
      model: "taken_out",
      pctBps: 1000,
      sellerOnboardingMode: "invite_only",
    });

    const res = await POST(makeReq({ businessName: "Test Seller", inviteToken: "any.token" }));
    expect(res.status).toBe(500);
  });

  it("returns 200 when sellerOnboardingMode is open regardless of provided token", async () => {
    mockGetCurrentIdentity.mockResolvedValue(makeSession());
    mockGetFeeConfigFromDb.mockResolvedValue({
      model: "taken_out",
      pctBps: 1000,
      sellerOnboardingMode: "open",
    });

    const res = await POST(makeReq({ businessName: "Test Seller", inviteToken: "some.token" }));
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.ok).toBe(true);
  });
});
