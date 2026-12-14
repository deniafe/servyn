import { describe, it, expect, vi, beforeEach } from "vitest";
import type { NextRequest } from "next/server";

vi.mock("server-only", () => ({}));

const mockRequireAuth = vi.fn();
vi.mock("@/lib/auth", () => ({
  requireAuth: (...args: unknown[]) => mockRequireAuth(...args),
}));

const mockCreateAdminInvitation = vi.fn();
const mockListAdminInvitations = vi.fn();
vi.mock("@servyn/domain-admin", () => ({
  createAdminRepository: () => ({
    createAdminInvitation: (...args: unknown[]) => mockCreateAdminInvitation(...args),
    listAdminInvitations: (...args: unknown[]) => mockListAdminInvitations(...args),
  }),
}));

const mockFindUserByEmail = vi.fn();
vi.mock("@servyn/domain-identity", () => ({
  createIdentityRepository: () => ({
    findUserByEmail: (...args: unknown[]) => mockFindUserByEmail(...args),
  }),
}));

const mockInsertNotification = vi.fn();
vi.mock("@servyn/domain-notifications", () => ({
  createNotificationsRepository: () => ({
    insertNotification: (...args: unknown[]) => mockInsertNotification(...args),
  }),
}));

const mockSendEmail = vi.fn();
vi.mock("@/lib/email", () => ({
  sendEmail: (...args: unknown[]) => mockSendEmail(...args),
}));

vi.mock("@servyn/db", () => ({
  getDb: () => ({}),
}));

vi.mock("@servyn/core", () => ({
  newUlid: () => "01JADMININV0001",
}));

vi.mock("@servyn/observability", () => ({
  createLogger: () => ({ info: vi.fn(), warn: vi.fn(), error: vi.fn() }),
}));

import { POST } from "./route";

function makeSession(adminRoles: string[]) {
  return {
    clerkUserId: "clerk_1",
    activeRole: "admin",
    identity: {
      user: {
        id: "01JADMIN001",
        email: "deniafe@gmail.com",
        status: "active",
        isAdmin: adminRoles.length > 0,
        adminRoles,
      },
      roles: ["customer", "admin"],
      customerProfile: null,
      vendorProfile: null,
    },
  };
}

function makeReq(body: unknown): NextRequest {
  return new Request("http://localhost/api/v1/admin/admin-invitations", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  }) as unknown as NextRequest;
}

describe("POST /api/v1/admin/admin-invitations", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockCreateAdminInvitation.mockResolvedValue(undefined);
    mockSendEmail.mockResolvedValue(true);
    mockInsertNotification.mockResolvedValue({});
  });

  it("returns 403 INSUFFICIENT_ADMIN_ROLE when caller is support (not super_admin)", async () => {
    mockRequireAuth.mockResolvedValue(makeSession(["support"]));
    const res = await POST(makeReq({ email: "helper@gmail.com", adminRoles: ["support"] }));
    expect(res.status).toBe(403);
    const json = await res.json();
    expect(json.error.code).toBe("INSUFFICIENT_ADMIN_ROLE");
  });

  it("returns 400 GMAIL_REQUIRED for non-Gmail email addresses", async () => {
    mockRequireAuth.mockResolvedValue(makeSession(["super_admin"]));
    const res = await POST(makeReq({ email: "helper@outlook.com", adminRoles: ["support"] }));
    expect(res.status).toBe(400);
    const json = await res.json();
    expect(json.error.code).toBe("GMAIL_REQUIRED");
  });

  it("creates invitation, sends email, and inserts in-app notification when user already exists", async () => {
    mockRequireAuth.mockResolvedValue(makeSession(["super_admin"]));
    mockFindUserByEmail.mockResolvedValue({
      id: "01JUSER002",
      email: "helper@gmail.com",
      status: "active",
    });

    const res = await POST(makeReq({ email: "Helper@Gmail.com", adminRoles: ["support", "social_growth"] }));
    expect(res.status).toBe(200);
    const json = await res.json() as {
      ok: boolean;
      data: { email: string; url: string; emailSent: boolean; inAppSent: boolean };
    };
    expect(json.ok).toBe(true);
    expect(json.data.email).toBe("helper@gmail.com");
    expect(json.data.url).toContain("/admin-invite/");
    expect(json.data.emailSent).toBe(true);
    expect(json.data.inAppSent).toBe(true);
    expect(mockSendEmail).toHaveBeenCalledTimes(1);
    expect(mockInsertNotification).toHaveBeenCalledTimes(1);
  });
});
