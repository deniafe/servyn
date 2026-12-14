import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("server-only", () => ({}));

const mockRequireAdminApi = vi.fn();
vi.mock("@/lib/admin-auth", () => ({
  requireAdminApi: (...args: unknown[]) => mockRequireAdminApi(...args),
}));

vi.mock("@servyn/observability", () => ({
  createLogger: () => ({ info: vi.fn(), warn: vi.fn(), error: vi.fn() }),
}));

vi.mock("@servyn/core", () => ({ newUlid: () => "01JTESTULID0000" }));

const mockSelect = vi.fn();
const mockInsertValues = vi.fn();
vi.mock("@servyn/db", () => ({
  getDb: () => ({
    select: (...args: unknown[]) => mockSelect(...args),
    insert: () => ({ values: (...args: unknown[]) => mockInsertValues(...args) }),
  }),
  feeWaivers: Symbol("feeWaivers"),
  vendorProfiles: Symbol("vendorProfiles"),
  auditLog: Symbol("auditLog"),
  eq: vi.fn(),
  gte: vi.fn(),
  or: vi.fn(),
  isNull: vi.fn(),
}));

function makeAdminGate() {
  return {
    ok: true as const,
    session: {
      identity: { user: { id: "01JADMIN001" } },
    },
  };
}

import { GET, POST } from "./route";
import type { NextRequest } from "next/server";

describe("GET /api/v1/admin/fee-waivers", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns 401 when unauthenticated", async () => {
    mockRequireAdminApi.mockResolvedValue({
      ok: false,
      response: Response.json({ ok: false, error: { code: "UNAUTHORIZED" } }, { status: 401 }),
    });
    const res = await GET();
    expect(res.status).toBe(401);
  });

  it("includes vendorName field in GET response", async () => {
    mockRequireAdminApi.mockResolvedValue(makeAdminGate());

    // Mock the fluent query builder chain
    const mockFrom = vi.fn().mockReturnThis();
    const mockLeftJoin = vi.fn().mockReturnThis();
    const mockWhere = vi.fn().mockReturnThis();
    const mockLimit = vi.fn().mockResolvedValue([
      {
        id: "01JWAIVER001",
        kind: "early_adopter",
        vendorId: "01JVENDOR001",
        vendorName: "Lola's Hair Studio",
        startsOn: new Date("2026-01-01T00:00:00Z"),
        endsOn: null,
        feeOverrideBps: 500,
        promoCode: null,
        createdAt: new Date("2026-01-01T00:00:00Z"),
      },
    ]);
    mockSelect.mockReturnValue({
      from: mockFrom,
      leftJoin: mockLeftJoin,
      where: mockWhere,
      limit: mockLimit,
    });
    // Chain: select({...}).from(feeWaivers).leftJoin(...).where(...).limit(100)
    mockFrom.mockReturnValue({ leftJoin: mockLeftJoin });
    mockLeftJoin.mockReturnValue({ where: mockWhere });
    mockWhere.mockReturnValue({ limit: mockLimit });

    const res = await GET();
    expect(res.status).toBe(200);
    const json = await res.json() as { ok: boolean; data: { waivers: Array<{ vendorName: string | null }> } };
    expect(json.ok).toBe(true);
    expect(json.data.waivers[0]).toHaveProperty("vendorName");
    expect(json.data.waivers[0]?.vendorName).toBe("Lola's Hair Studio");
  });

  it("vendorName is null for platform-wide waivers (null vendorId)", async () => {
    mockRequireAdminApi.mockResolvedValue(makeAdminGate());

    const mockFrom = vi.fn();
    const mockLeftJoin = vi.fn();
    const mockWhere = vi.fn();
    const mockLimit = vi.fn().mockResolvedValue([
      {
        id: "01JWAIVER002",
        kind: "promo",
        vendorId: null,
        vendorName: null,
        startsOn: new Date("2026-01-01T00:00:00Z"),
        endsOn: new Date("2027-01-01T00:00:00Z"),
        feeOverrideBps: 300,
        promoCode: "LAUNCH10",
        createdAt: new Date("2026-01-01T00:00:00Z"),
      },
    ]);
    mockSelect.mockReturnValue({ from: mockFrom });
    mockFrom.mockReturnValue({ leftJoin: mockLeftJoin });
    mockLeftJoin.mockReturnValue({ where: mockWhere });
    mockWhere.mockReturnValue({ limit: mockLimit });

    const res = await GET();
    expect(res.status).toBe(200);
    const json = await res.json() as { ok: boolean; data: { waivers: Array<{ vendorName: string | null; vendorId: string | null }> } };
    expect(json.data.waivers[0]?.vendorName).toBeNull();
    expect(json.data.waivers[0]?.vendorId).toBeNull();
  });
});

describe("POST /api/v1/admin/fee-waivers", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  function makePostReq(body: unknown): NextRequest {
    return new Request("http://localhost/api/v1/admin/fee-waivers", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }) as unknown as NextRequest;
  }

  it("returns 400 when startsOn is not a valid date", async () => {
    mockRequireAdminApi.mockResolvedValue(makeAdminGate());
    const res = await POST(
      makePostReq({
        kind: "promo",
        startsOn: "not-a-date",
        feeOverridePctBps: 500,
      }),
    );
    expect(res.status).toBe(400);
    const json = await res.json();
    expect(json.error.code).toBe("BAD_REQUEST");
  });

  it("returns 400 when endsOn is earlier than startsOn", async () => {
    mockRequireAdminApi.mockResolvedValue(makeAdminGate());
    const res = await POST(
      makePostReq({
        kind: "promo",
        startsOn: "2026-06-01",
        endsOn: "2026-05-01",
        feeOverridePctBps: 500,
      }),
    );
    expect(res.status).toBe(400);
    const json = await res.json();
    expect(json.error.code).toBe("BAD_REQUEST");
  });
});
