import { describe, it, expect, vi, beforeEach } from "vitest";
import type { NextRequest } from "next/server";

vi.mock("server-only", () => ({}));

const mockRequireAuth = vi.fn();
vi.mock("@/lib/auth", () => ({
  requireAuth: (...args: unknown[]) => mockRequireAuth(...args),
}));

const mockFindUserByEmail = vi.fn();
vi.mock("@servyn/domain-identity", () => ({
  createIdentityRepository: () => ({
    findUserByEmail: (...args: unknown[]) => mockFindUserByEmail(...args),
  }),
}));

const mockFindAdminUsers = vi.fn();
const mockPromoteToAdmin = vi.fn();
const mockFindUserDetailForAdmin = vi.fn();
const mockCountActiveSuperAdmins = vi.fn();
const mockUpdateAdminRoles = vi.fn();

vi.mock("@servyn/domain-admin", () => ({
  createAdminRepository: () => ({
    findAdminUsers: (...args: unknown[]) => mockFindAdminUsers(...args),
    promoteToAdmin: (...args: unknown[]) => mockPromoteToAdmin(...args),
    findUserDetailForAdmin: (...args: unknown[]) => mockFindUserDetailForAdmin(...args),
    countActiveSuperAdmins: (...args: unknown[]) => mockCountActiveSuperAdmins(...args),
    updateAdminRoles: (...args: unknown[]) => mockUpdateAdminRoles(...args),
  }),
}));

vi.mock("@servyn/db", () => ({
  getDb: () => ({}),
}));

vi.mock("@servyn/observability", () => ({
  createLogger: () => ({ info: vi.fn(), warn: vi.fn(), error: vi.fn() }),
}));

import { POST } from "./route";
import { PATCH as PATCH_ROLES } from "./[id]/roles/route";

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

describe("Admin Users RBAC endpoints", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("blocks non-super_admin (e.g. trust_ops) from promoting admins", async () => {
    mockRequireAuth.mockResolvedValue(makeSession(["trust_ops"]));
    const req = new Request("http://localhost/api/v1/admin/admin-users", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "a@gmail.com", adminRoles: ["support"] }),
    }) as unknown as NextRequest;

    const res = await POST(req);
    expect(res.status).toBe(403);
    const json = await res.json();
    expect(json.error.code).toBe("INSUFFICIENT_ADMIN_ROLE");
  });

  it("blocks demoting the last active super_admin", async () => {
    mockRequireAuth.mockResolvedValue(makeSession(["super_admin"]));
    mockFindUserDetailForAdmin.mockResolvedValue({
      id: "01JOTHERADMIN",
      email: "other@gmail.com",
      status: "active",
      isAdmin: true,
      adminRoles: ["super_admin"],
    });
    mockCountActiveSuperAdmins.mockResolvedValue(1);

    const req = new Request("http://localhost/api/v1/admin/admin-users/01JOTHERADMIN/roles", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ adminRoles: ["support"] }),
    }) as unknown as NextRequest;

    const res = await PATCH_ROLES(req, { params: Promise.resolve({ id: "01JOTHERADMIN" }) });
    expect(res.status).toBe(400);
    const json = await res.json();
    expect(json.error.code).toBe("LAST_SUPER_ADMIN");
  });
});
