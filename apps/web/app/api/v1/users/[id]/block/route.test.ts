import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest, NextResponse } from "next/server";

vi.mock("server-only", () => ({}));

const mocks = vi.hoisted(() => ({
  findBlockByPair: vi.fn(),
  insertUserBlock: vi.fn(),
  deleteUserBlock: vi.fn(),
  insertAuditLogEntry: vi.fn(),
  getCurrentIdentity: vi.fn(),
}));

vi.mock("@servyn/db", () => ({ getDb: vi.fn(() => ({})) }));
vi.mock("@servyn/observability", () => ({
  createLogger: () => ({ info: vi.fn(), warn: vi.fn(), error: vi.fn() }),
}));
vi.mock("@servyn/domain-messaging", () => ({
  createMessagingRepository: vi.fn(() => ({
    findBlockByPair: mocks.findBlockByPair,
    insertUserBlock: mocks.insertUserBlock,
    deleteUserBlock: mocks.deleteUserBlock,
  })),
}));
vi.mock("@servyn/domain-admin", () => ({
  createAdminRepository: vi.fn(() => ({
    insertAuditLogEntry: mocks.insertAuditLogEntry,
  })),
}));
vi.mock("@/lib/auth", () => ({
  getCurrentIdentity: mocks.getCurrentIdentity,
}));
vi.mock("@/lib/api-guard", () => ({
  appErrorResponse: vi.fn((err: unknown) =>
    NextResponse.json(
      { ok: false, error: { code: "INTERNAL_ERROR", message: String(err) } },
      { status: 500 },
    ),
  ),
}));

import { POST, DELETE } from "./route";

const fakeSession = {
  identity: { user: { id: "user-123", email: "test@example.com", status: "active", isAdmin: false } },
  activeRole: "customer" as const,
  hasMfa: false,
  impersonatedBy: null,
};

function makeContext(id: string) {
  return { params: Promise.resolve({ id }) };
}

describe("POST & DELETE /api/v1/users/[id]/block", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getCurrentIdentity.mockResolvedValue(fakeSession);
    mocks.insertAuditLogEntry.mockResolvedValue(undefined);
  });

  it("returns 401 when unauthenticated", async () => {
    mocks.getCurrentIdentity.mockResolvedValue(null);
    const req = new NextRequest("http://localhost/api/v1/users/user-456/block", { method: "POST" });
    const res = await POST(req, makeContext("user-456"));
    expect(res.status).toBe(401);
  });

  it("returns 403 during read-only impersonation", async () => {
    mocks.getCurrentIdentity.mockResolvedValue({
      ...fakeSession,
      impersonatedBy: { actorId: "admin-1", targetEmail: "test@example.com", expiresAt: Date.now() + 60_000 },
    });
    const req = new NextRequest("http://localhost/api/v1/users/user-456/block", { method: "POST" });
    const res = await POST(req, makeContext("user-456"));
    expect(res.status).toBe(403);
  });

  it("returns 400 when user attempts to block themselves", async () => {
    const req = new NextRequest("http://localhost/api/v1/users/user-123/block", { method: "POST" });
    const res = await POST(req, makeContext("user-123"));
    expect(res.status).toBe(400);
    expect(mocks.insertUserBlock).not.toHaveBeenCalled();
  });

  it("returns 201 and writes user.block audit log for a new block", async () => {
    mocks.findBlockByPair.mockResolvedValue(null);
    mocks.insertUserBlock.mockResolvedValue({
      id: "block-1",
      blockerId: "user-123",
      blockedId: "user-456",
      createdAt: new Date(),
    });

    const req = new NextRequest("http://localhost/api/v1/users/user-456/block", { method: "POST" });
    const res = await POST(req, makeContext("user-456"));
    expect(res.status).toBe(201);
    const data = (await res.json()) as { ok: boolean; data: { blockId: string } };
    expect(data).toEqual({ ok: true, data: { blockId: "block-1" } });
    expect(mocks.insertAuditLogEntry).toHaveBeenCalledWith(
      expect.objectContaining({
        actorId: "user-123",
        action: "user.block",
        resourceType: "user",
        resourceId: "user-456",
      }),
    );
  });

  it("returns 200 idempotently when pair is already blocked", async () => {
    mocks.findBlockByPair.mockResolvedValue({
      id: "existing-block",
      blockerId: "user-123",
      blockedId: "user-456",
      createdAt: new Date(),
    });

    const req = new NextRequest("http://localhost/api/v1/users/user-456/block", { method: "POST" });
    const res = await POST(req, makeContext("user-456"));
    expect(res.status).toBe(200);
    const data = (await res.json()) as { ok: boolean; data: { blockId: string } };
    expect(data).toEqual({ ok: true, data: { blockId: "existing-block" } });
    expect(mocks.insertUserBlock).not.toHaveBeenCalled();
  });

  it("unblocks user and returns 200 on DELETE", async () => {
    mocks.deleteUserBlock.mockResolvedValue(undefined);
    const req = new NextRequest("http://localhost/api/v1/users/user-456/block", { method: "DELETE" });
    const res = await DELETE(req, makeContext("user-456"));
    expect(res.status).toBe(200);
    expect(mocks.deleteUserBlock).toHaveBeenCalledWith("user-123", "user-456");
  });
});
