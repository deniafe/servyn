import { describe, it, expect, vi, beforeEach } from "vitest";
import type { NextRequest } from "next/server";

vi.mock("server-only", () => ({}));

const mockGetCurrentIdentity = vi.fn();
vi.mock("@/lib/auth", () => ({
  getCurrentIdentity: (...args: unknown[]) => mockGetCurrentIdentity(...args),
}));

const mockEnforceRateLimit = vi.fn();
vi.mock("@/lib/api-guard", () => ({
  enforceRateLimit: (...args: unknown[]) => mockEnforceRateLimit(...args),
}));

const mockFindPolicyVersionById = vi.fn();
vi.mock("@servyn/domain-booking", () => ({
  createBookingRepository: () => ({
    findPolicyVersionById: (...args: unknown[]) => mockFindPolicyVersionById(...args),
  }),
}));

const mockUpdateLastAcceptedPolicyVersion = vi.fn();
vi.mock("@servyn/domain-identity", () => ({
  createIdentityRepository: () => ({
    updateLastAcceptedPolicyVersion: (...args: unknown[]) =>
      mockUpdateLastAcceptedPolicyVersion(...args),
  }),
}));

const mockInsertValues = vi.fn();
const mockTransaction = vi.fn();
vi.mock("@servyn/db", () => ({
  getDb: () => ({
    transaction: (...args: unknown[]) => mockTransaction(...args),
  }),
  auditLog: Symbol("auditLog"),
}));

vi.mock("@servyn/observability", () => ({
  createLogger: () => ({
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
  }),
}));

import { POST } from "./route";

function makeReq(body: unknown): NextRequest {
  return new Request("http://localhost/api/v1/policy/accept", {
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
      user: {
        id: "01JUSER001",
        status: "active",
        lastAcceptedPolicyVersionId: null,
      },
      roles: ["customer"],
      customerProfile: null,
      vendorProfile: null,
    },
    ...overrides,
  };
}

describe("POST /api/v1/policy/accept", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockEnforceRateLimit.mockResolvedValue(null);
    mockInsertValues.mockResolvedValue(undefined);
    mockUpdateLastAcceptedPolicyVersion.mockResolvedValue(undefined);
    mockTransaction.mockImplementation(async (fn: (tx: unknown) => Promise<void>) => {
      await fn({
        insert: () => ({
          values: (...args: unknown[]) => mockInsertValues(...args),
        }),
      });
    });
  });

  it("returns 401 JSON when unauthenticated", async () => {
    mockGetCurrentIdentity.mockResolvedValue(null);
    const res = await POST(makeReq({ policyVersionId: "01JPOLICY001" }));
    expect(res.status).toBe(401);
    const json = await res.json();
    expect(json).toEqual({
      ok: false,
      error: { code: "UNAUTHORIZED", message: "Sign in required" },
    });
  });

  it("returns 403 JSON when impersonating a user", async () => {
    mockGetCurrentIdentity.mockResolvedValue(
      makeSession({
        impersonatedBy: {
          actorClerkId: "clerk_admin",
          targetEmail: "user@example.com",
          expiresAt: Date.now() + 60_000,
        },
      }),
    );
    const res = await POST(makeReq({ policyVersionId: "01JPOLICY001" }));
    expect(res.status).toBe(403);
    const json = await res.json();
    expect(json.ok).toBe(false);
    expect(json.error.code).toBe("FORBIDDEN");
    expect(mockTransaction).not.toHaveBeenCalled();
  });

  it("returns 400 when policyVersionId is missing or empty", async () => {
    mockGetCurrentIdentity.mockResolvedValue(makeSession());
    const res = await POST(makeReq({ policyVersionId: "" }));
    expect(res.status).toBe(400);
    const json = await res.json();
    expect(json.error.code).toBe("BAD_REQUEST");
  });

  it("returns 404 when the policy version does not exist", async () => {
    mockGetCurrentIdentity.mockResolvedValue(makeSession());
    mockFindPolicyVersionById.mockResolvedValue(null);
    const res = await POST(makeReq({ policyVersionId: "01JMISSING" }));
    expect(res.status).toBe(404);
    const json = await res.json();
    expect(json.error.code).toBe("NOT_FOUND");
  });

  it("updates user and writes audit_log inside a transaction on success", async () => {
    mockGetCurrentIdentity.mockResolvedValue(makeSession());
    mockFindPolicyVersionById.mockResolvedValue({
      id: "01JPOLICY001",
      version: "v2.0.0",
    });

    const res = await POST(makeReq({ policyVersionId: "01JPOLICY001" }));
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json).toEqual({ ok: true });

    expect(mockTransaction).toHaveBeenCalledTimes(1);
    expect(mockUpdateLastAcceptedPolicyVersion).toHaveBeenCalledWith(
      "01JUSER001",
      "01JPOLICY001",
    );
    expect(mockInsertValues).toHaveBeenCalledWith(
      expect.objectContaining({
        actorId: "01JUSER001",
        action: "policy.accepted",
        resourceType: "policy_version",
        resourceId: "01JPOLICY001",
        metadata: { version: "v2.0.0" },
      }),
    );
  });
});
