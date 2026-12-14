import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("server-only", () => ({}));

const mockRequireAuth = vi.fn();
vi.mock("@/lib/auth", () => ({
  requireAuth: (...args: unknown[]) => mockRequireAuth(...args),
}));

const mockFindUserDetailForAdmin = vi.fn();
const mockSoftDeleteUser = vi.fn();

vi.mock("@servyn/domain-admin", () => ({
  createAdminRepository: () => ({
    findUserDetailForAdmin: (...args: unknown[]) => mockFindUserDetailForAdmin(...args),
    softDeleteUser: (...args: unknown[]) => mockSoftDeleteUser(...args),
  }),
}));

vi.mock("@servyn/db", () => ({
  getDb: () => ({}),
}));

vi.mock("@servyn/observability", () => ({
  createLogger: () => ({ info: vi.fn(), warn: vi.fn(), error: vi.fn() }),
}));

import { DELETE } from "./route";

function makeSession(adminRoles: string[]) {
  return {
    clerkUserId: "clerk_1",
    activeRole: "admin",
    identity: {
      user: {
        id: "01JADMIN001",
        email: "ops@gmail.com",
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

describe("DELETE /api/v1/admin/users/[id]", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns 403 for support admin", async () => {
    mockRequireAuth.mockResolvedValue(makeSession(["support"]));
    const res = await DELETE(new Request("http://localhost/api/v1/admin/users/01JTARGET"), {
      params: Promise.resolve({ id: "01JTARGET" }),
    });
    expect(res.status).toBe(403);
    const json = await res.json();
    expect(json.error.code).toBe("INSUFFICIENT_ADMIN_ROLE");
  });

  it("blocks trust_ops from deleting a super_admin account", async () => {
    mockRequireAuth.mockResolvedValue(makeSession(["trust_ops"]));
    mockFindUserDetailForAdmin.mockResolvedValue({
      id: "01JSUPER",
      email: "deniafe@gmail.com",
      status: "active",
      isAdmin: true,
      adminRoles: ["super_admin"],
    });

    const res = await DELETE(new Request("http://localhost/api/v1/admin/users/01JSUPER"), {
      params: Promise.resolve({ id: "01JSUPER" }),
    });
    expect(res.status).toBe(403);
    expect(mockSoftDeleteUser).not.toHaveBeenCalled();
  });

  it("allows trust_ops to delete a regular user", async () => {
    mockRequireAuth.mockResolvedValue(makeSession(["trust_ops"]));
    mockFindUserDetailForAdmin.mockResolvedValue({
      id: "01JUSER999",
      email: "user@example.com",
      status: "active",
      isAdmin: false,
      adminRoles: [],
    });
    mockSoftDeleteUser.mockResolvedValue({ ok: true });

    const res = await DELETE(new Request("http://localhost/api/v1/admin/users/01JUSER999"), {
      params: Promise.resolve({ id: "01JUSER999" }),
    });
    expect(res.status).toBe(200);
    expect(mockSoftDeleteUser).toHaveBeenCalledWith("01JUSER999", "01JADMIN001");
  });
});
