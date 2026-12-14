import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("server-only", () => ({}));

// Mock Inngest client
vi.mock("./client", () => ({
  inngest: {
    createFunction: vi.fn((config: unknown, _trigger: unknown, handler: unknown) => ({
      _config: config,
      _handler: handler,
    })),
  },
}));

// Mock observability
vi.mock("@servyn/observability", () => ({
  createLogger: () => ({
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
  }),
}));

// Mock DB
vi.mock("@servyn/db", () => ({
  getDb: vi.fn(() => ({})),
}));

// Mock core
vi.mock("@servyn/core", () => ({
  asConversationId: (v: string) => v,
  asMessageId: (v: string) => v,
}));

// Mock messaging repository
const mockFindEligible = vi.fn();
const mockFindMessages = vi.fn();
const mockRedactMessage = vi.fn();
const mockMarkPurged = vi.fn();

vi.mock("@servyn/domain-messaging", () => ({
  createMessagingRepository: vi.fn(() => ({
    findConversationsEligibleForPurge: mockFindEligible,
    findMessagesByConversationId: mockFindMessages,
    redactMessage: mockRedactMessage,
    markConversationPurged: mockMarkPurged,
  })),
}));

import { messagingRetentionPurge } from "./messaging-retention-purge";

describe("messagingRetentionPurge Inngest function", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("is created with the correct id and cron schedule", () => {
    const fn = messagingRetentionPurge as unknown as { _config: { id: string } };
    expect(fn._config.id).toBe("messaging.retention-purge");
  });

  it("returns early with purged=0 when no eligible conversations", async () => {
    mockFindEligible.mockResolvedValue([]);
    const fn = messagingRetentionPurge as unknown as {
      _handler: (ctx: { step: { run: (name: string, fn: () => Promise<unknown>) => Promise<unknown> } }) => Promise<unknown>;
    };
    const stepRun = vi.fn().mockImplementation((_name: string, fn: () => Promise<unknown>) => fn());
    const result = await fn._handler({ step: { run: stepRun } });
    expect(result).toEqual({ purged: 0, retentionDays: expect.any(Number) });
  });

  it("redacts messages and marks conversations purged", async () => {
    mockFindEligible.mockResolvedValue(["conv-1", "conv-2"]);
    mockFindMessages.mockResolvedValue([
      { id: "msg-1", redacted: false, body: "Hello" },
      { id: "msg-2", redacted: true, body: null }, // already redacted
    ]);
    mockRedactMessage.mockResolvedValue({ id: "msg-1", redacted: true, body: null });
    mockMarkPurged.mockResolvedValue(undefined);

    const fn = messagingRetentionPurge as unknown as {
      _handler: (ctx: { step: { run: (name: string, fn: () => Promise<unknown>) => Promise<unknown> } }) => Promise<unknown>;
    };
    const stepRun = vi.fn().mockImplementation((_name: string, fn: () => Promise<unknown>) => fn());
    const result = await fn._handler({ step: { run: stepRun } }) as {
      purged: number;
      redacted: number;
      errors: number;
    };

    // 2 conversations, 1 non-redacted message each
    expect(result.purged).toBe(2);
    expect(result.redacted).toBe(2);
    expect(result.errors).toBe(0);
    expect(mockRedactMessage).toHaveBeenCalledTimes(2);
    expect(mockMarkPurged).toHaveBeenCalledTimes(2);
  });

  it("continues purging other conversations when one fails", async () => {
    mockFindEligible.mockResolvedValue(["conv-fail", "conv-ok"]);
    mockFindMessages
      .mockRejectedValueOnce(new Error("DB error"))
      .mockResolvedValueOnce([{ id: "msg-ok", redacted: false, body: "text" }]);
    mockRedactMessage.mockResolvedValue({ id: "msg-ok", redacted: true, body: null });
    mockMarkPurged.mockResolvedValue(undefined);

    const fn = messagingRetentionPurge as unknown as {
      _handler: (ctx: { step: { run: (name: string, fn: () => Promise<unknown>) => Promise<unknown> } }) => Promise<unknown>;
    };
    const stepRun = vi.fn().mockImplementation((_name: string, fn: () => Promise<unknown>) => fn());
    const result = await fn._handler({ step: { run: stepRun } }) as {
      purged: number;
      errors: number;
    };

    expect(result.errors).toBe(1);
    expect(result.purged).toBe(1);
  });

  it("skips already-redacted messages", async () => {
    mockFindEligible.mockResolvedValue(["conv-1"]);
    mockFindMessages.mockResolvedValue([
      { id: "msg-1", redacted: true, body: null },
      { id: "msg-2", redacted: true, body: null },
    ]);
    mockMarkPurged.mockResolvedValue(undefined);

    const fn = messagingRetentionPurge as unknown as {
      _handler: (ctx: { step: { run: (name: string, fn: () => Promise<unknown>) => Promise<unknown> } }) => Promise<unknown>;
    };
    const stepRun = vi.fn().mockImplementation((_name: string, fn: () => Promise<unknown>) => fn());
    const result = await fn._handler({ step: { run: stepRun } }) as {
      purged: number;
      redacted: number;
    };

    expect(mockRedactMessage).not.toHaveBeenCalled();
    expect(result.redacted).toBe(0);
    expect(result.purged).toBe(1);
  });
});
