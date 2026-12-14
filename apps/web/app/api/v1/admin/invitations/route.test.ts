import { describe, it, expect, vi, beforeEach } from "vitest";
import type { NextRequest } from "next/server";

vi.mock("server-only", () => ({}));

const mockRequireAdminApi = vi.fn();
vi.mock("@/lib/admin-auth", () => ({
  requireAdminApi: (...args: unknown[]) => mockRequireAdminApi(...args),
}));

const mockInsertValues = vi.fn();
vi.mock("@servyn/db", () => ({
  getDb: () => ({
    transaction: async (
      fn: (tx: { insert: () => { values: (args: unknown) => Promise<void> } }) => Promise<void>,
    ) => {
      await fn({
        insert: () => ({
          values: async (args: unknown) => {
            mockInsertValues(args);
          },
        }),
      });
    },
  }),
  vendorInvitations: Symbol("vendorInvitations"),
  auditLog: Symbol("auditLog"),
}));

vi.mock("@servyn/observability", () => ({
  createLogger: () => ({
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
  }),
}));

let ulidCallCount = 0;
vi.mock("@servyn/core", () => ({
  newUlid: () => `01JTESTULID${ulidCallCount++}`,
}));

// Provide a stable INVITE_TOKEN_SECRET for tests
vi.stubEnv("INVITE_TOKEN_SECRET", "test-secret-32-chars-padding-here");
vi.stubEnv("NEXT_PUBLIC_APP_URL", "https://servyn.net");

import { POST } from "./route";

function makeAdminSession() {
  return {
    ok: true as const,
    session: {
      clerkUserId: "clerk_admin",
      hasMfa: true,
      activeRole: "admin",
      identity: {
        user: { id: "01JADMIN001", status: "active", isAdmin: true },
        roles: ["admin"],
        customerProfile: null,
        vendorProfile: null,
      },
    },
  };
}

function makeReq(body: unknown = {}): NextRequest {
  return new Request("http://localhost/api/v1/admin/invitations", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  }) as unknown as NextRequest;
}

describe("POST /api/v1/admin/invitations", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns 401 when unauthenticated", async () => {
    mockRequireAdminApi.mockResolvedValue({
      ok: false,
      response: Response.json(
        { ok: false, error: { code: "UNAUTHORIZED", message: "Unauthorized" } },
        { status: 401 },
      ),
    });
    const res = await POST(makeReq());
    expect(res.status).toBe(401);
  });

  it("returns 403 when non-admin", async () => {
    mockRequireAdminApi.mockResolvedValue({
      ok: false,
      response: Response.json(
        { ok: false, error: { code: "FORBIDDEN", message: "Forbidden" } },
        { status: 403 },
      ),
    });
    const res = await POST(makeReq());
    expect(res.status).toBe(403);
  });

  it("returns 400 when note is too long", async () => {
    mockRequireAdminApi.mockResolvedValue(makeAdminSession());
    const res = await POST(makeReq({ note: "x".repeat(501) }));
    expect(res.status).toBe(400);
    const json = await res.json();
    expect(json.ok).toBe(false);
    expect(json.error.code).toBe("BAD_REQUEST");
  });

  it("returns ok:true with token, url, expiresAt, note on valid request", async () => {
    mockRequireAdminApi.mockResolvedValue(makeAdminSession());

    const res = await POST(makeReq({ note: "Manchester hair stylist cohort 1" }));
    expect(res.status).toBe(200);
    const json = await res.json() as { ok: boolean; data: { token: string; url: string; expiresAt: string; note: string | null } };
    expect(json.ok).toBe(true);
    expect(json.data.token).toBeTruthy();
    expect(json.data.url).toContain("?intent=vendor&invite=");
    expect(json.data.expiresAt).toBeTruthy();
    expect(json.data.note).toBe("Manchester hair stylist cohort 1");
  });

  it("generated URL contains intent=vendor&invite= query params", async () => {
    mockRequireAdminApi.mockResolvedValue(makeAdminSession());
    const res = await POST(makeReq({ note: "Test cohort" }));
    const json = await res.json() as { ok: boolean; data: { url: string } };
    expect(json.data.url).toMatch(/[?&]intent=vendor/);
    expect(json.data.url).toMatch(/[?&]invite=/);
  });

  it("token is a non-empty string containing a dot separator (payload.signature)", async () => {
    mockRequireAdminApi.mockResolvedValue(makeAdminSession());
    const res = await POST(makeReq());
    const json = await res.json() as { ok: boolean; data: { token: string } };
    expect(json.data.token).toMatch(/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/);
  });

  it("two successive calls produce distinct tokens", async () => {
    mockRequireAdminApi.mockResolvedValue(makeAdminSession());
    const [res1, res2] = await Promise.all([POST(makeReq()), POST(makeReq())]);
    const [j1, j2] = await Promise.all([
      res1.json() as Promise<{ data: { token: string } }>,
      res2.json() as Promise<{ data: { token: string } }>,
    ]);
    // Tokens differ because payload contains different IDs from the incrementing ulid counter
    expect(j1.data.token).toBeTruthy();
    expect(j2.data.token).toBeTruthy();
    expect(j1.data.token).not.toBe(j2.data.token);
    // Both tokens should be valid format
    expect(j1.data.token).toMatch(/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/);
    expect(j2.data.token).toMatch(/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/);
  });
});
