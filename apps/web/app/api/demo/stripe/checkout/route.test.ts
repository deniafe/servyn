import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

vi.mock("server-only", () => ({}));

const mockGetCurrentIdentity = vi.fn();
vi.mock("@/lib/auth", () => ({
  getCurrentIdentity: (...args: unknown[]) => mockGetCurrentIdentity(...args),
}));

const mockEnforceRateLimit = vi.fn();
vi.mock("@/lib/api-guard", () => ({
  createApiLogger: () => ({
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
  }),
  enforceRateLimit: (...args: unknown[]) => mockEnforceRateLimit(...args),
}));

vi.mock("@servyn/observability", () => ({
  getClientIp: () => "127.0.0.1",
}));

vi.mock("@/lib/stripe", () => ({
  getStripeClient: () => ({
    paymentIntents: {
      create: vi.fn(),
    },
  }),
}));

import { POST } from "./route";

const VALID_PAYLOAD = {
  invoiceId: "inv_123",
  title: "Knotless Braids",
  subtotalMinor: 5000,
  feeMinor: 500,
  totalMinor: 5500,
  kind: "service",
  providerName: "Nadia Studio",
};

function makeRequest(body: unknown = VALID_PAYLOAD): Request {
  return new Request("http://localhost/api/demo/stripe/checkout", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("POST /api/demo/stripe/checkout", () => {
  const originalNodeEnv = process.env["NODE_ENV"];

  beforeEach(() => {
    vi.clearAllMocks();
    mockEnforceRateLimit.mockResolvedValue(null);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    if (originalNodeEnv !== undefined) {
      vi.stubEnv("NODE_ENV", originalNodeEnv);
    }
  });

  it("returns 404 in production even with a valid payload", async () => {
    vi.stubEnv("NODE_ENV", "production");

    const res = await POST(makeRequest(VALID_PAYLOAD));
    expect(res.status).toBe(404);
    const json = (await res.json()) as { ok: boolean; error: { code: string } };
    expect(json.ok).toBe(false);
    expect(json.error.code).toBe("NOT_FOUND");
  });

  it("returns 401 for unauthenticated requests in non-production", async () => {
    vi.stubEnv("NODE_ENV", "test");
    mockGetCurrentIdentity.mockResolvedValue(null);

    const res = await POST(makeRequest(VALID_PAYLOAD));
    expect(res.status).toBe(401);
    const json = (await res.json()) as { ok: boolean; error: { code: string } };
    expect(json.ok).toBe(false);
    expect(json.error.code).toBe("UNAUTHENTICATED");
  });
});
