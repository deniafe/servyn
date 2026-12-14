import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const mockGetCurrentIdentity = vi.fn();
const mockRequireAuth = vi.fn();
vi.mock("@/lib/auth", () => ({
  getCurrentIdentity: () => mockGetCurrentIdentity(),
  requireAuth: () => mockRequireAuth(),
}));

vi.mock("@/lib/api-guard", () => ({
  createApiLogger: () => ({ info: vi.fn(), warn: vi.fn(), error: vi.fn() }),
  enforceRateLimit: vi.fn().mockResolvedValue(null),
  appErrorResponse: vi.fn(),
}));

vi.mock("@servyn/db", () => ({
  getDb: vi.fn(),
}));

vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
}));

import { PATCH as patchMe } from "./route";
import { PATCH as patchNotificationPrefs } from "../account/notification-preferences/route";

const IMPERSONATED_SESSION = {
  clerkUserId: "clerk_target",
  activeRole: "customer" as const,
  impersonatedBy: {
    actorClerkId: "clerk_admin",
    targetEmail: "customer@example.com",
    expiresAt: Date.now() + 60_000,
  },
  identity: {
    user: {
      id: "user_target",
      email: "customer@example.com",
      status: "active",
      isAdmin: false,
    },
    customerProfile: null,
    vendorProfile: null,
    roles: ["customer"],
  },
};

describe("impersonation read-only guards", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetCurrentIdentity.mockResolvedValue(IMPERSONATED_SESSION);
    mockRequireAuth.mockResolvedValue(IMPERSONATED_SESSION);
  });

  it("blocks PATCH /api/v1/me during impersonation with 403", async () => {
    const req = new Request("http://localhost/api/v1/me", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ marketingOptIn: false }),
    });
    const res = await patchMe(req);
    expect(res.status).toBe(403);
    const json = (await res.json()) as { ok: boolean; error?: { code?: string } };
    expect(json.ok).toBe(false);
    expect(json.error?.code).toBe("IMPERSONATION_READ_ONLY");
  });

  it("blocks PATCH /api/v1/account/notification-preferences during impersonation with 403", async () => {
    const req = new Request("http://localhost/api/v1/account/notification-preferences", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: false }),
    });
    const res = await patchNotificationPrefs(req);
    expect(res.status).toBe(403);
    const json = (await res.json()) as { ok: boolean; error?: { code?: string } };
    expect(json.ok).toBe(false);
    expect(json.error?.code).toBe("IMPERSONATION_READ_ONLY");
  });
});
