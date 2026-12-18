import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest, NextResponse } from "next/server";

vi.mock("server-only", () => ({}));

const mocks = vi.hoisted(() => ({
  insertUserReport: vi.fn(),
  setConversationRetentionHeld: vi.fn(),
  insertSupportTicket: vi.fn(),
  flagReportedListing: vi.fn(),
  insertAuditLogEntry: vi.fn(),
  getCurrentIdentity: vi.fn(),
  enforceRateLimit: vi.fn(),
}));

vi.mock("@servyn/db", () => ({ getDb: vi.fn(() => ({})) }));
vi.mock("@servyn/core", () => ({ asConversationId: (v: string) => v }));
vi.mock("@servyn/observability", () => ({
  createLogger: () => ({ info: vi.fn(), warn: vi.fn(), error: vi.fn() }),
}));
vi.mock("@servyn/domain-messaging", () => ({
  createMessagingRepository: vi.fn(() => ({
    insertUserReport: mocks.insertUserReport,
    setConversationRetentionHeld: mocks.setConversationRetentionHeld,
  })),
}));
vi.mock("@servyn/domain-admin", () => ({
  createAdminRepository: vi.fn(() => ({
    insertAuditLogEntry: mocks.insertAuditLogEntry,
    insertSupportTicket: mocks.insertSupportTicket,
    flagReportedListing: mocks.flagReportedListing,
  })),
}));
vi.mock("@/lib/auth", () => ({
  getCurrentIdentity: mocks.getCurrentIdentity,
}));
vi.mock("@/lib/api-guard", () => ({
  enforceRateLimit: mocks.enforceRateLimit,
  appErrorResponse: vi.fn((err: unknown) =>
    NextResponse.json(
      { ok: false, error: { code: "INTERNAL_ERROR", message: String(err) } },
      { status: 500 },
    ),
  ),
}));

import { POST } from "./route";

function makeRequest(body: unknown) {
  return new NextRequest("http://localhost/api/v1/reports", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

const fakeSession = {
  identity: { user: { id: "user-123", email: "test@example.com", status: "active", isAdmin: false } },
  activeRole: "customer" as const,
  hasMfa: false,
  impersonatedBy: null,
};

describe("POST /api/v1/reports", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getCurrentIdentity.mockResolvedValue(fakeSession);
    mocks.enforceRateLimit.mockResolvedValue(null);
    mocks.insertUserReport.mockResolvedValue({
      id: "report-1",
      reporterId: "user-123",
      subjectKind: "vendor",
      subjectId: "vendor-1",
      reason: "spam",
      detail: null,
      state: "open",
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    mocks.insertAuditLogEntry.mockResolvedValue(undefined);
    mocks.insertSupportTicket.mockResolvedValue({ id: "ticket-1" });
    mocks.flagReportedListing.mockResolvedValue(null);
  });

  it("returns 422 for invalid body", async () => {
    const res = await POST(makeRequest({ subjectKind: "INVALID", subjectId: "x", reason: "spam" }));
    expect(res.status).toBe(422);
  });

  it("returns 400 when user tries to report themselves", async () => {
    const res = await POST(makeRequest({ subjectKind: "user", subjectId: "user-123", reason: "spam" }));
    expect(res.status).toBe(400);
  });

  it("returns 201 for a valid vendor report", async () => {
    const res = await POST(makeRequest({ subjectKind: "vendor", subjectId: "vendor-1", reason: "spam" }));
    expect(res.status).toBe(201);
    const data = (await res.json()) as { ok: boolean; data: { reportId: string } };
    expect(data.ok).toBe(true);
    expect(data.data.reportId).toBe("report-1");
  });

  it("creates a support ticket for vendor reports", async () => {
    await POST(makeRequest({ subjectKind: "vendor", subjectId: "vendor-1", reason: "misleading" }));
    expect(mocks.insertSupportTicket).toHaveBeenCalledWith(
      expect.objectContaining({ queue: "listing_reports" }),
    );
  });

  it("sets retention_held and creates a listing_reports ticket with TicketNote metadata for message reports", async () => {
    mocks.setConversationRetentionHeld.mockResolvedValue(undefined);
    await POST(makeRequest({ subjectKind: "message", subjectId: "conv-1", reason: "harassment" }));
    expect(mocks.setConversationRetentionHeld).toHaveBeenCalledWith("conv-1", true);
    expect(mocks.insertSupportTicket).toHaveBeenCalledWith(
      expect.objectContaining({
        queue: "listing_reports",
        notes: [
          expect.objectContaining({
            id: "report-report-1",
            adminId: "system",
            reportId: "report-1",
            subjectKind: "message",
            subjectId: "conv-1",
          }),
        ],
      }),
    );
  });

  it("does NOT create a support ticket for review reports", async () => {
    await POST(makeRequest({ subjectKind: "review", subjectId: "review-1", reason: "offensive" }));
    expect(mocks.insertSupportTicket).not.toHaveBeenCalled();
    expect(mocks.flagReportedListing).not.toHaveBeenCalled();
  });

  it("creates a listing_reports ticket without immediately delisting for listing reports", async () => {
    await POST(makeRequest({ subjectKind: "listing", subjectId: "prod-1", reason: "misleading" }));
    expect(mocks.flagReportedListing).not.toHaveBeenCalled();
    expect(mocks.insertSupportTicket).toHaveBeenCalledWith(
      expect.objectContaining({ queue: "listing_reports" }),
    );
  });

  it("does NOT call flagReportedListing for vendor or message reports", async () => {
    await POST(makeRequest({ subjectKind: "vendor", subjectId: "vendor-1", reason: "spam" }));
    expect(mocks.flagReportedListing).not.toHaveBeenCalled();
  });

  it("writes an audit log entry for every report", async () => {
    await POST(makeRequest({ subjectKind: "vendor", subjectId: "vendor-1", reason: "spam" }));
    expect(mocks.insertAuditLogEntry).toHaveBeenCalledWith(
      expect.objectContaining({ action: "user.report" }),
    );
  });

  it("returns 401 when unauthenticated", async () => {
    mocks.getCurrentIdentity.mockResolvedValue(null);
    const res = await POST(makeRequest({ subjectKind: "vendor", subjectId: "v1", reason: "spam" }));
    expect(res.status).toBe(401);
  });

  it("returns 403 during read-only impersonation", async () => {
    mocks.getCurrentIdentity.mockResolvedValue({
      ...fakeSession,
      impersonatedBy: { actorId: "admin-1", targetEmail: "test@example.com", expiresAt: Date.now() + 60_000 },
    });
    const res = await POST(makeRequest({ subjectKind: "vendor", subjectId: "v1", reason: "spam" }));
    expect(res.status).toBe(403);
  });

  it("returns 429 when rate limited", async () => {
    mocks.enforceRateLimit.mockResolvedValue(
      NextResponse.json({ ok: false }, { status: 429 }),
    );
    const res = await POST(makeRequest({ subjectKind: "vendor", subjectId: "v1", reason: "spam" }));
    expect(res.status).toBe(429);
  });
});
