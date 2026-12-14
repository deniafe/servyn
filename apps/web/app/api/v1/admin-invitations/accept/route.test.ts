import { describe, it, expect, vi, beforeEach } from "vitest";
import type { NextRequest } from "next/server";

vi.mock("server-only", () => ({}));

const mockGetCurrentIdentity = vi.fn();
vi.mock("@/lib/auth", () => ({
  getCurrentIdentity: (...args: unknown[]) => mockGetCurrentIdentity(...args),
}));

const mockCurrentUser = vi.fn();
vi.mock("@clerk/nextjs/server", () => ({
  currentUser: (...args: unknown[]) => mockCurrentUser(...args),
}));

const mockFindAdminInvitationByToken = vi.fn();
const mockAcceptAdminInvitation = vi.fn();
vi.mock("@servyn/domain-identity", () => ({
  createIdentityRepository: () => ({
    findAdminInvitationByToken: (...args: unknown[]) => mockFindAdminInvitationByToken(...args),
    acceptAdminInvitation: (...args: unknown[]) => mockAcceptAdminInvitation(...args),
  }),
}));

const mockInsertAuditValues = vi.fn();
vi.mock("@servyn/db", () => ({
  getDb: () => ({
    insert: () => ({
      values: (...args: unknown[]) => {
        mockInsertAuditValues(...args);
        return Promise.resolve();
      },
    }),
  }),
  auditLog: Symbol("auditLog"),
}));

vi.mock("@servyn/core", () => ({
  newUlid: () => "01JAUDIT0001",
}));

vi.mock("@servyn/observability", () => ({
  createLogger: () => ({ info: vi.fn(), warn: vi.fn(), error: vi.fn() }),
}));

import { POST } from "./route";

function makeReq(token = "valid-token"): NextRequest {
  return new Request("http://localhost/api/v1/admin-invitations/accept", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token }),
  }) as unknown as NextRequest;
}

describe("POST /api/v1/admin-invitations/accept", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetCurrentIdentity.mockResolvedValue({
      clerkUserId: "clerk_2",
      activeRole: "customer",
      identity: {
        user: { id: "01JUSER002", email: "helper@gmail.com", status: "active", isAdmin: false, adminRoles: [] },
        roles: ["customer"],
        customerProfile: null,
        vendorProfile: null,
      },
    });
    mockFindAdminInvitationByToken.mockResolvedValue({
      id: "01JINV001",
      token: "valid-token",
      email: "helper@gmail.com",
      adminRoles: ["support"],
      invitedBy: "01JADMIN001",
      status: "pending",
      expiresAt: new Date(Date.now() + 86_400_000),
    });
  });

  it("rejects email+password user (no verified Google external account) with 403 GMAIL_OAUTH_REQUIRED", async () => {
    mockCurrentUser.mockResolvedValue({
      externalAccounts: [],
    });

    const res = await POST(makeReq());
    expect(res.status).toBe(403);
    const json = await res.json();
    expect(json.error.code).toBe("GMAIL_OAUTH_REQUIRED");
    expect(mockAcceptAdminInvitation).not.toHaveBeenCalled();
  });

  it("rejects Google OAuth user whose Gmail does not match the invited email", async () => {
    mockCurrentUser.mockResolvedValue({
      externalAccounts: [
        {
          provider: "oauth_google",
          emailAddress: "someoneelse@gmail.com",
          verification: { status: "verified" },
        },
      ],
    });

    const res = await POST(makeReq());
    expect(res.status).toBe(403);
    const json = await res.json();
    expect(json.error.code).toBe("GMAIL_OAUTH_REQUIRED");
  });

  it("accepts invitation and grants roles when verified Google OAuth matches invited Gmail", async () => {
    mockCurrentUser.mockResolvedValue({
      externalAccounts: [
        {
          provider: "oauth_google",
          emailAddress: "Helper@gmail.com",
          verification: { status: "verified" },
        },
      ],
    });
    mockAcceptAdminInvitation.mockResolvedValue(["support"]);

    const res = await POST(makeReq());
    expect(res.status).toBe(200);
    const json = await res.json() as { ok: boolean; data: { adminRoles: string[] } };
    expect(json.ok).toBe(true);
    expect(json.data.adminRoles).toEqual(["support"]);
    expect(mockAcceptAdminInvitation).toHaveBeenCalledWith({
      invitationId: "01JINV001",
      userId: "01JUSER002",
      adminRoles: ["support"],
    });
  });
});
