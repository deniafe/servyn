import { describe, expect, it, vi, beforeEach } from "vitest";
import { NextRequest, NextResponse } from "next/server";

const {
  requireAdminApiMock,
  findSupportTicketByIdMock,
  generateObjectMock,
} = vi.hoisted(() => ({
  requireAdminApiMock: vi.fn(),
  findSupportTicketByIdMock: vi.fn(),
  generateObjectMock: vi.fn(),
}));

vi.mock("@/lib/admin-auth", () => ({
  requireAdminApi: requireAdminApiMock,
}));

vi.mock("@/lib/api-guard", () => ({
  enforceRateLimit: vi.fn(() => Promise.resolve(null)),
}));

vi.mock("@servyn/db", () => ({
  getDb: vi.fn(() => ({})),
}));

vi.mock("@servyn/domain-admin", () => ({
  createAdminRepository: () => ({
    findSupportTicketById: findSupportTicketByIdMock,
  }),
}));

vi.mock("@servyn/ai", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@servyn/ai")>();
  return {
    ...actual,
    getLlmProvider: () => ({
      generateObject: generateObjectMock,
    }),
  };
});

import { POST } from "./route";

describe("POST /api/v1/admin/ai/support-draft", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns 403 when admin lacks admin.support.read", async () => {
    requireAdminApiMock.mockResolvedValue({
      ok: false,
      response: NextResponse.json({ ok: false }, { status: 403 }),
    });

    const req = new NextRequest("http://localhost:3000/api/v1/admin/ai/support-draft", {
      method: "POST",
      body: JSON.stringify({ ticketId: "tkt_1" }),
    });
    const res = await POST(req);
    expect(res.status).toBe(403);
  });

  it("returns drafted support reply when authorized", async () => {
    requireAdminApiMock.mockResolvedValue({
      ok: true,
      session: { identity: { user: { id: "usr_1", isAdmin: true, adminRoles: ["support"] } } },
    });
    findSupportTicketByIdMock.mockResolvedValue({
      id: "tkt_1",
      subject: "Where is my refund?",
      body: "I cancelled yesterday.",
      queue: "payments",
      state: "open",
      notes: [],
    });
    generateObjectMock.mockResolvedValue({
      object: {
        urgency: "medium",
        category: "refund_enquiry",
        summary: "Customer asking about refund status.",
        suggestedQueue: "payments",
        draftReply: "Hi there, we are checking your protected payment refund status now.",
        internalChecklist: ["Verify refund_pending state in /admin/payments"],
      },
      usage: { totalTokens: 120 },
    });

    const req = new NextRequest("http://localhost:3000/api/v1/admin/ai/support-draft", {
      method: "POST",
      body: JSON.stringify({ ticketId: "tkt_1" }),
    });
    const res = await POST(req);
    expect(res.status).toBe(200);
    const json = (await res.json()) as { ok: boolean; data: { urgency: string } };
    expect(json.ok).toBe(true);
    expect(json.data.urgency).toBe("medium");
  });
});
