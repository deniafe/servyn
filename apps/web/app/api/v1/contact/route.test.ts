import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const mocks = vi.hoisted(() => ({
  enforceRateLimit: vi.fn(),
  getCurrentIdentity: vi.fn(),
  insertSupportTicket: vi.fn(),
  sendEmail: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@servyn/observability", () => ({
  getClientIp: () => "127.0.0.1",
  createLogger: () => ({ info: vi.fn(), warn: vi.fn(), error: vi.fn() }),
}));
vi.mock("@/lib/api-guard", () => ({
  createApiLogger: () => ({ info: vi.fn(), warn: vi.fn(), error: vi.fn() }),
  enforceRateLimit: mocks.enforceRateLimit,
}));
vi.mock("@/lib/auth", () => ({
  getCurrentIdentity: mocks.getCurrentIdentity,
}));
vi.mock("@servyn/db", () => ({
  getDb: () => ({}),
}));
vi.mock("@servyn/domain-admin", () => ({
  createAdminRepository: () => ({
    insertSupportTicket: mocks.insertSupportTicket,
  }),
}));
vi.mock("@/lib/email", () => ({
  sendEmail: mocks.sendEmail,
}));

import { POST } from "./route";

function makeReq(body: Record<string, unknown>) {
  return new NextRequest("http://localhost:3000/api/v1/contact", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("POST /api/v1/contact", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    delete process.env["TURNSTILE_SECRET_KEY"];
    mocks.enforceRateLimit.mockResolvedValue(null);
    mocks.getCurrentIdentity.mockResolvedValue(null);
    mocks.sendEmail.mockResolvedValue(true);
  });

  it("returns 400 for invalid message payload", async () => {
    const res = await POST(makeReq({ email: "bad", message: "short" }));
    expect(res.status).toBe(400);
  });

  it("fails closed with 400 when TURNSTILE_SECRET_KEY is set and token is missing", async () => {
    process.env["TURNSTILE_SECRET_KEY"] = "secret";
    const res = await POST(
      makeReq({
        email: "user@example.com",
        subject: "General Enquiry",
        message: "Hello, I need help with my booking please.",
      }),
    );
    expect(res.status).toBe(400);
  });

  it("succeeds and creates support ticket for authenticated user", async () => {
    mocks.getCurrentIdentity.mockResolvedValue({ identity: { user: { id: "usr_1" } } });
    const res = await POST(
      makeReq({
        firstName: "Kwame",
        lastName: "Test",
        email: "kwame@example.com",
        subject: "Booking Help",
        message: "Hello, I need help with my booking please.",
      }),
    );
    expect(res.status).toBe(200);
    expect(mocks.insertSupportTicket).toHaveBeenCalledTimes(1);
    expect(mocks.sendEmail).toHaveBeenCalledTimes(1);
  });
});
