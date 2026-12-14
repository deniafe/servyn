import { describe, it, expect, vi } from "vitest";

// Mock server-only
vi.mock("server-only", () => ({}));

// Mock @servyn/core
vi.mock("@servyn/core", () => ({
  asConversationId: (v: string) => v,
  asMessageId: (v: string) => v,
  asBookingId: (v: string) => v,
  asOrderId: (v: string) => v,
  asUserId: (v: string) => v,
  newUlid: () => `ulid-${Math.random().toString(36).slice(2, 10)}`,
}));

// Mock @servyn/db — just the parts we need
vi.mock("@servyn/db", () => ({
  conversations: { id: "id", bookingId: "booking_id", orderId: "order_id", retentionHeld: "retention_held", purgedAt: "purged_at", createdAt: "created_at" },
  messages: { id: "id", conversationId: "conversation_id", senderId: "sender_id", body: "body", attachments: "attachments", redacted: "redacted", createdAt: "created_at" },
  userReports: { id: "id", reporterId: "reporter_id", subjectKind: "subject_kind", subjectId: "subject_id", reason: "reason", detail: "detail", state: "state", createdAt: "created_at", updatedAt: "updated_at" },
  userBlocks: { id: "id", blockerId: "blocker_id", blockedId: "blocked_id", createdAt: "created_at" },
  customerProfiles: { userId: "user_id", displayName: "display_name", id: "id" },
  vendorProfiles: { userId: "user_id", id: "id", isSeller: "is_seller" },
  users: { id: "id", email: "email" },
  and: (...args: unknown[]) => ({ and: args }),
  desc: (col: unknown) => ({ desc: col }),
  eq: (a: unknown, b: unknown) => ({ eq: [a, b] }),
  lt: (a: unknown, b: unknown) => ({ lt: [a, b] }),
  or: (...args: unknown[]) => ({ or: args }),
  sql: vi.fn((template: TemplateStringsArray) => ({ sql: template.join("") })),
}));

import { createMessagingRepository } from "./repository";

function makeExecutor(overrides: Partial<Record<string, unknown>> = {}) {
  const defaults: Record<string, unknown> = {
    insert: vi.fn().mockReturnValue({
      values: vi.fn().mockReturnValue({
        returning: vi.fn().mockResolvedValue([{
          id: "test-id",
          bookingId: null,
          orderId: "order-1",
          retentionHeld: false,
          purgedAt: null,
          createdAt: new Date("2024-01-01"),
          conversationId: "conv-1",
          senderId: "user-1",
          body: "Hello",
          attachments: null,
          redacted: false,
          reporterId: "user-1",
          subjectKind: "vendor",
          subjectId: "vendor-1",
          reason: "spam",
          detail: null,
          state: "open",
          updatedAt: new Date("2024-01-01"),
          blockerId: "user-a",
          blockedId: "user-b",
        }]),
      }),
    }),
    update: vi.fn().mockReturnValue({
      set: vi.fn().mockReturnValue({
        where: vi.fn().mockReturnValue({
          returning: vi.fn().mockResolvedValue([{
            id: "test-id",
            conversationId: "conv-1",
            senderId: "user-1",
            body: null,
            attachments: null,
            redacted: true,
            createdAt: new Date("2024-01-01"),
            retentionHeld: true,
            purgedAt: null,
            bookingId: null,
            orderId: "order-1",
            state: "reviewed",
            reporterId: "user-1",
            subjectKind: "vendor",
            subjectId: "vendor-1",
            reason: "spam",
            detail: null,
            updatedAt: new Date("2024-01-01"),
          }]),
        }),
      }),
    }),
    delete: vi.fn().mockReturnValue({
      where: vi.fn().mockResolvedValue(undefined),
    }),
    select: vi.fn().mockReturnValue({
      from: vi.fn().mockReturnValue({
        where: vi.fn().mockReturnValue({
          limit: vi.fn().mockResolvedValue([]),
        }),
        innerJoin: vi.fn().mockReturnValue({
          leftJoin: vi.fn().mockReturnValue({
            leftJoin: vi.fn().mockReturnValue({
              where: vi.fn().mockReturnValue({
                orderBy: vi.fn().mockResolvedValue([]),
              }),
            }),
            where: vi.fn().mockReturnValue({
              orderBy: vi.fn().mockResolvedValue([]),
            }),
          }),
        }),
        orderBy: vi.fn().mockReturnValue({
          limit: vi.fn().mockResolvedValue([]),
        }),
      }),
    }),
    execute: vi.fn().mockResolvedValue([]),
  };
  return { ...defaults, ...overrides } as unknown as Parameters<typeof createMessagingRepository>[0];
}

describe("createMessagingRepository — U32 extensions", () => {
  describe("insertUserReport", () => {
    it("inserts a report and returns the mapped result", async () => {
      const insertMock = vi.fn().mockReturnValue({
        values: vi.fn().mockReturnValue({
          returning: vi.fn().mockResolvedValue([{
            id: "test-id",
            reporterId: "user-1",
            subjectKind: "vendor",
            subjectId: "vendor-1",
            reason: "spam",
            detail: null,
            state: "open",
            createdAt: new Date("2024-01-01"),
            updatedAt: new Date("2024-01-01"),
          }]),
        }),
      });
      const executor = makeExecutor({ insert: insertMock });
      const repo = createMessagingRepository(executor);
      const result = await repo.insertUserReport({
        reporterId: "user-1",
        subjectKind: "vendor",
        subjectId: "vendor-1",
        reason: "spam",
      });
      expect(result.id).toBe("test-id");
      expect(result.state).toBe("open");
      expect(result.reason).toBe("spam");
      expect(insertMock).toHaveBeenCalled();
    });
  });

  describe("findUserReportsByReporter", () => {
    it("queries reports for a given reporterId", async () => {
      const orderByMock = vi.fn().mockResolvedValue([{
        id: "rep-1",
        reporterId: "user-1",
        subjectKind: "vendor",
        subjectId: "vendor-1",
        reason: "spam",
        detail: null,
        state: "open",
        createdAt: new Date("2024-01-01"),
        updatedAt: new Date("2024-01-01"),
      }]);
      const selectMock = vi.fn().mockReturnValue({
        from: vi.fn().mockReturnValue({
          where: vi.fn().mockReturnValue({
            orderBy: orderByMock,
          }),
        }),
      });
      const executor = makeExecutor({ select: selectMock });
      const repo = createMessagingRepository(executor);
      const result = await repo.findUserReportsByReporter("user-1");
      expect(result).toHaveLength(1);
      expect(result[0]?.reporterId).toBe("user-1");
      expect(selectMock).toHaveBeenCalled();
    });
  });

  describe("insertUserBlock", () => {
    it("inserts a block between two users", async () => {
      const executor = makeExecutor();
      const repo = createMessagingRepository(executor);
      const result = await repo.insertUserBlock("user-a", "user-b");
      expect(result.blockerId).toBe("user-a");
      expect(result.blockedId).toBe("user-b");
    });
  });

  describe("deleteUserBlock", () => {
    it("calls delete with correct condition", async () => {
      const deleteMock = vi.fn().mockReturnValue({
        where: vi.fn().mockResolvedValue(undefined),
      });
      const executor = makeExecutor({ delete: deleteMock });
      const repo = createMessagingRepository(executor);
      await expect(repo.deleteUserBlock("user-a", "user-b")).resolves.toBeUndefined();
      expect(deleteMock).toHaveBeenCalled();
    });
  });

  describe("isBlockedBetween", () => {
    it("returns false when no block exists", async () => {
      const executor = makeExecutor();
      const repo = createMessagingRepository(executor);
      const result = await repo.isBlockedBetween("user-a", "user-b");
      expect(result).toBe(false);
    });

    it("returns true when block exists", async () => {
      const selectWithBlock = vi.fn().mockReturnValue({
        from: vi.fn().mockReturnValue({
          where: vi.fn().mockReturnValue({
            limit: vi.fn().mockResolvedValue([{ id: "block-id" }]),
          }),
        }),
      });
      const executor = makeExecutor({ select: selectWithBlock });
      const repo = createMessagingRepository(executor);
      const result = await repo.isBlockedBetween("user-a", "user-b");
      expect(result).toBe(true);
    });
  });

  describe("setConversationRetentionHeld", () => {
    it("calls update with the held flag", async () => {
      const updateMock = vi.fn().mockReturnValue({
        set: vi.fn().mockReturnValue({
          where: vi.fn().mockResolvedValue(undefined),
        }),
      });
      const executor = makeExecutor({ update: updateMock });
      const repo = createMessagingRepository(executor);
      await expect(repo.setConversationRetentionHeld("conv-1" as unknown as import("@servyn/core").ConversationId, true)).resolves.toBeUndefined();
      expect(updateMock).toHaveBeenCalled();
    });
  });

  describe("updateUserReportState", () => {
    it("updates state to reviewed", async () => {
      const executor = makeExecutor();
      const repo = createMessagingRepository(executor);
      const result = await repo.updateUserReportState("report-1", "reviewed");
      expect(result.state).toBe("reviewed");
    });
  });

  describe("findBlockByPair", () => {
    it("returns null when no block found", async () => {
      const executor = makeExecutor();
      const repo = createMessagingRepository(executor);
      const result = await repo.findBlockByPair("user-a", "user-b");
      expect(result).toBeNull();
    });
  });

  describe("findBlocksByBlocker", () => {
    it("returns an empty array when no blocks", async () => {
      const executor = makeExecutor();
      const repo = createMessagingRepository(executor);
      const result = await repo.findBlocksByBlocker("user-a");
      expect(result).toEqual([]);
    });
  });

  describe("markConversationPurged", () => {
    it("calls update on the conversation", async () => {
      const updateMock = vi.fn().mockReturnValue({
        set: vi.fn().mockReturnValue({
          where: vi.fn().mockResolvedValue(undefined),
        }),
      });
      const executor = makeExecutor({ update: updateMock });
      const repo = createMessagingRepository(executor);
      await expect(repo.markConversationPurged("conv-1" as unknown as import("@servyn/core").ConversationId)).resolves.toBeUndefined();
      expect(updateMock).toHaveBeenCalled();
    });
  });

  describe("findMessageById", () => {
    it("returns null when message does not exist", async () => {
      const executor = makeExecutor();
      const repo = createMessagingRepository(executor);
      const result = await repo.findMessageById("msg-missing" as unknown as import("@servyn/core").MessageId);
      expect(result).toBeNull();
    });
  });

  describe("findMessagesByConversationIdLimit", () => {
    it("orders descending for limit and reverses back to chronological order", async () => {
      const older = {
        id: "msg-1",
        conversationId: "conv-1",
        senderId: "user-1",
        body: "First",
        attachments: null,
        redacted: false,
        createdAt: new Date("2024-01-01T10:00:00Z"),
      };
      const newer = {
        id: "msg-2",
        conversationId: "conv-1",
        senderId: "user-2",
        body: "Second",
        attachments: null,
        redacted: false,
        createdAt: new Date("2024-01-01T10:05:00Z"),
      };
      const selectMock = vi.fn().mockReturnValue({
        from: vi.fn().mockReturnValue({
          where: vi.fn().mockReturnValue({
            orderBy: vi.fn().mockReturnValue({
              limit: vi.fn().mockResolvedValue([newer, older]),
            }),
          }),
        }),
      });
      const executor = makeExecutor({ select: selectMock });
      const repo = createMessagingRepository(executor);
      const result = await repo.findMessagesByConversationIdLimit(
        "conv-1" as unknown as import("@servyn/core").ConversationId,
        50,
      );
      expect(result.map((m) => m.id)).toEqual(["msg-1", "msg-2"]);
    });
  });

  describe("findConversationsEligibleForPurge", () => {
    it("returns empty array when executor returns no rows", async () => {
      const executor = makeExecutor({ execute: vi.fn().mockResolvedValue([]) });
      const repo = createMessagingRepository(executor);
      const result = await repo.findConversationsEligibleForPurge(90);
      expect(result).toEqual([]);
    });

    it("maps row ids to ConversationId values", async () => {
      const executor = makeExecutor({
        execute: vi.fn().mockResolvedValue([{ id: "conv-abc" }, { id: "conv-def" }]),
      });
      const repo = createMessagingRepository(executor);
      const result = await repo.findConversationsEligibleForPurge(90);
      expect(result).toEqual(["conv-abc", "conv-def"]);
    });
  });
});
