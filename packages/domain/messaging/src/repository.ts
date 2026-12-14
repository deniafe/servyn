import "server-only";
import { and, desc, eq, lt, or, sql } from "drizzle-orm";
import type { DbExecutor } from "@servyn/db";
import {
  conversations,
  messages,
  userReports,
  userBlocks,
  customerProfiles,
  vendorProfiles,
  users,
  type ConversationRow,
  type NewConversationRow,
  type MessageRow,
  type NewMessageRow,
  type UserReportRow,
  type UserBlockRow,
} from "@servyn/db";
import {
  asConversationId,
  asMessageId,
  asBookingId,
  asOrderId,
  asUserId,
  newUlid,
  type ConversationId,
  type MessageId,
  type BookingId,
  type OrderId,
  type UserId,
} from "@servyn/core";
import {
  MessageAttachmentsSchema,
  type MessageAttachments,
  type SubjectKind,
  type UserReport,
  type UserBlock,
  type CreateUserReportInput,
} from "./schema";

export interface Conversation {
  id: ConversationId;
  bookingId: BookingId | null;
  orderId: OrderId | null;
  retentionHeld: boolean;
  purgedAt: Date | null;
  createdAt: Date;
}

export interface Message {
  id: MessageId;
  conversationId: ConversationId;
  senderId: UserId;
  body: string | null;
  attachments: MessageAttachments;
  redacted: boolean;
  createdAt: Date;
}

export interface UserBlockWithBlockedUser extends UserBlock {
  blockedDisplayName: string;
  blockedEmail: string;
  blockedRoles: Array<"customer" | "vendor" | "seller">;
}

export interface UserReportWithReporter extends UserReport {
  reporterEmail: string;
}

export function mapConversation(row: ConversationRow): Conversation {
  return {
    id: asConversationId(row.id),
    bookingId:
      row.bookingId !== null && row.bookingId !== undefined ? asBookingId(row.bookingId) : null,
    orderId: row.orderId !== null && row.orderId !== undefined ? asOrderId(row.orderId) : null,
    retentionHeld: row.retentionHeld,
    purgedAt: row.purgedAt ?? null,
    createdAt: row.createdAt,
  };
}

export function mapMessage(row: MessageRow): Message {
  return {
    id: asMessageId(row.id),
    conversationId: asConversationId(row.conversationId),
    senderId: asUserId(row.senderId),
    body: row.body ?? null,
    attachments:
      row.attachments !== null && row.attachments !== undefined
        ? MessageAttachmentsSchema.parse(row.attachments)
        : [],
    redacted: row.redacted,
    createdAt: row.createdAt,
  };
}

function mapUserReport(row: UserReportRow): UserReport {
  return {
    id: row.id,
    reporterId: row.reporterId,
    subjectKind: row.subjectKind,
    subjectId: row.subjectId,
    reason: row.reason,
    detail: row.detail ?? null,
    state: row.state,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function mapUserBlock(row: UserBlockRow): UserBlock {
  return {
    id: row.id,
    blockerId: row.blockerId,
    blockedId: row.blockedId,
    createdAt: row.createdAt,
  };
}

export function createMessagingRepository(executor: DbExecutor) {
  return {
    // ── conversations ─────────────────────────────────────────────────────────

    async insertConversation(data: Omit<NewConversationRow, "id">): Promise<Conversation> {
      const id = newUlid();
      const [row] = await executor
        .insert(conversations)
        .values({ ...data, id })
        .returning();
      if (!row) throw new Error("Insert conversation returned no row");
      return mapConversation(row);
    },

    async findConversationById(id: ConversationId): Promise<Conversation | null> {
      const [row] = await executor
        .select()
        .from(conversations)
        .where(eq(conversations.id, id))
        .limit(1);
      return row ? mapConversation(row) : null;
    },

    async findConversationByBookingId(bookingId: BookingId): Promise<Conversation | null> {
      const [row] = await executor
        .select()
        .from(conversations)
        .where(eq(conversations.bookingId, bookingId))
        .limit(1);
      return row ? mapConversation(row) : null;
    },

    async findConversationByOrderId(orderId: OrderId): Promise<Conversation | null> {
      const [row] = await executor
        .select()
        .from(conversations)
        .where(eq(conversations.orderId, orderId))
        .limit(1);
      return row ? mapConversation(row) : null;
    },

    /** U32: Set/clear the retention hold flag on a conversation. */
    async setConversationRetentionHeld(
      conversationId: ConversationId,
      held: boolean,
    ): Promise<void> {
      await executor
        .update(conversations)
        .set({ retentionHeld: held })
        .where(eq(conversations.id, conversationId));
    },

    /**
     * U32: Find conversations eligible for the nightly purge.
     * Eligible = not held, not already purged, linked booking/order is terminal,
     * booking/order completed more than `olderThanDays` days ago.
     */
    async findConversationsEligibleForPurge(olderThanDays: number): Promise<ConversationId[]> {
      const cutoff = new Date(Date.now() - olderThanDays * 24 * 60 * 60 * 1000);
      const rows = await executor.execute<{ id: string }>(sql`
        SELECT c.id FROM conversations c
        WHERE c.retention_held = false
          AND c.purged_at IS NULL
          AND (
            -- booking-scoped: booking is completed/cancelled and updated before cutoff
            (
              c.booking_id IS NOT NULL
              AND EXISTS (
                SELECT 1 FROM bookings b
                WHERE b.id = c.booking_id
                  AND b.status IN ('completed', 'cancelled')
                  AND b.updated_at < ${cutoff}
                  AND NOT EXISTS (
                    SELECT 1 FROM disputes d
                    WHERE d.booking_id = b.id
                      AND d.state IN ('open', 'under_review')
                  )
                  AND NOT EXISTS (
                    SELECT 1 FROM safeguarding_reports sr
                    WHERE sr.booking_id = b.id
                      AND sr.state IN ('open', 'under_review')
                  )
              )
            )
            OR
            -- order-scoped: order is delivered/completed/cancelled, updated before cutoff, no open return/dispute
            (
              c.order_id IS NOT NULL
              AND EXISTS (
                SELECT 1 FROM orders o
                WHERE o.id = c.order_id
                  AND o.status IN ('delivered', 'completed', 'cancelled')
                  AND o.updated_at < ${cutoff}
                  AND o.return_requested_at IS NULL
                  AND NOT EXISTS (
                    SELECT 1 FROM payments p
                    WHERE p.order_id = o.id
                      AND p.state IN ('disputed', 'under_review')
                  )
              )
            )
          )
        LIMIT 500
      `);
      const rawRows: unknown[] = Array.isArray(rows)
        ? rows
        : typeof rows === "object" && rows !== null && "rows" in rows && Array.isArray((rows as { rows: unknown }).rows)
          ? (rows as { rows: unknown[] }).rows
          : [];
      return rawRows
        .filter((r): r is { id: string } => typeof r === "object" && r !== null && typeof (r as { id?: unknown }).id === "string")
        .map((r) => asConversationId(r.id));
    },

    /** U32: Stamp purged_at on a conversation after its messages have been redacted. */
    async markConversationPurged(conversationId: ConversationId): Promise<void> {
      await executor
        .update(conversations)
        .set({ purgedAt: new Date() })
        .where(eq(conversations.id, conversationId));
    },

    // ── messages ─────────────────────────────────────────────────────────────

    /** Append-only: inserts a new message row. */
    async insertMessage(
      data: Omit<NewMessageRow, "id" | "attachments"> & {
        attachments?: MessageAttachments;
      },
    ): Promise<Message> {
      const id = newUlid();
      const [row] = await executor
        .insert(messages)
        .values({
          ...data,
          id,
          attachments: data.attachments ?? null,
        })
        .returning();
      if (!row) throw new Error("Insert message returned no row");
      return mapMessage(row);
    },

    async findMessageById(id: MessageId): Promise<Message | null> {
      const [row] = await executor
        .select()
        .from(messages)
        .where(eq(messages.id, id))
        .limit(1);
      return row ? mapMessage(row) : null;
    },

    async findMessagesByConversationId(conversationId: ConversationId): Promise<Message[]> {
      const rows = await executor
        .select()
        .from(messages)
        .where(eq(messages.conversationId, conversationId));
      return rows.map(mapMessage);
    },

    async findMessagesByConversationIdLimit(
      conversationId: ConversationId,
      limit: number,
    ): Promise<Message[]> {
      const rows = await executor
        .select()
        .from(messages)
        .where(eq(messages.conversationId, conversationId))
        .orderBy(desc(messages.createdAt))
        .limit(limit);
      return rows.reverse().map(mapMessage);
    },

    /** Dedicated redaction transition — sets body to null, redacted to true. */
    async redactMessage(id: MessageId): Promise<Message> {
      const [row] = await executor
        .update(messages)
        .set({ body: null, redacted: true })
        .where(eq(messages.id, id))
        .returning();
      if (!row) throw new Error("Redact message returned no row");
      return mapMessage(row);
    },

    // ── user reports ─────────────────────────────────────────────────────────

    async insertUserReport(data: CreateUserReportInput & { reporterId: string }): Promise<UserReport> {
      const id = newUlid();
      const now = new Date();
      const [row] = await executor
        .insert(userReports)
        .values({
          id,
          reporterId: data.reporterId,
          subjectKind: data.subjectKind,
          subjectId: data.subjectId,
          reason: data.reason,
          detail: data.detail ?? null,
          state: "open",
          createdAt: now,
          updatedAt: now,
        })
        .returning();
      if (!row) throw new Error("Insert user report returned no row");
      return mapUserReport(row);
    },

    async updateUserReportState(
      id: string,
      state: "reviewed" | "dismissed",
    ): Promise<UserReport> {
      const [row] = await executor
        .update(userReports)
        .set({ state, updatedAt: new Date() })
        .where(eq(userReports.id, id))
        .returning();
      if (!row) throw new Error("Update user report returned no row");
      return mapUserReport(row);
    },

    async findUserReportById(id: string): Promise<UserReport | null> {
      const [row] = await executor
        .select()
        .from(userReports)
        .where(eq(userReports.id, id))
        .limit(1);
      return row ? mapUserReport(row) : null;
    },

    async findUserReportsBySubject(subjectKind: SubjectKind, subjectId: string): Promise<UserReport[]> {
      const rows = await executor
        .select()
        .from(userReports)
        .where(
          and(
            eq(userReports.subjectKind, subjectKind),
            eq(userReports.subjectId, subjectId),
          ),
        );
      return rows.map(mapUserReport);
    },

    async findUserReportsByReporter(reporterId: string): Promise<UserReport[]> {
      const rows = await executor
        .select()
        .from(userReports)
        .where(eq(userReports.reporterId, reporterId))
        .orderBy(userReports.createdAt);
      return rows.map(mapUserReport);
    },

    async findUserReports(opts?: {
      state?: "open" | "reviewed" | "dismissed";
      subjectKind?: SubjectKind;
      cursor?: string;
      limit?: number;
    }): Promise<{ items: UserReportWithReporter[]; nextCursor: string | null }> {
      const limit = opts?.limit ?? 25;
      const conditions = [];
      if (opts?.state) {
        conditions.push(eq(userReports.state, opts.state));
      }
      if (opts?.subjectKind) {
        conditions.push(eq(userReports.subjectKind, opts.subjectKind));
      }
      if (opts?.cursor) {
        conditions.push(lt(userReports.id, opts.cursor));
      }

      const query = executor
        .select({
          report: userReports,
          reporterEmail: users.email,
        })
        .from(userReports)
        .innerJoin(users, eq(users.id, userReports.reporterId))
        .orderBy(desc(userReports.id))
        .limit(limit + 1);

      const rows =
        conditions.length > 0
          ? await query.where(and(...conditions))
          : await query;

      const hasMore = rows.length > limit;
      const sliced = hasMore ? rows.slice(0, limit) : rows;
      const lastItem = sliced[sliced.length - 1];

      return {
        items: sliced.map((r) => ({
          ...mapUserReport(r.report),
          reporterEmail: r.reporterEmail,
        })),
        nextCursor: hasMore && lastItem ? lastItem.report.id : null,
      };
    },

    // ── user blocks ─────────────────────────────────────────────────────────

    async insertUserBlock(blockerId: string, blockedId: string): Promise<UserBlock> {
      const id = newUlid();
      const [row] = await executor
        .insert(userBlocks)
        .values({ id, blockerId, blockedId, createdAt: new Date() })
        .returning();
      if (!row) throw new Error("Insert user block returned no row");
      return mapUserBlock(row);
    },

    async deleteUserBlock(blockerId: string, blockedId: string): Promise<void> {
      await executor
        .delete(userBlocks)
        .where(
          and(eq(userBlocks.blockerId, blockerId), eq(userBlocks.blockedId, blockedId)),
        );
    },

    async findBlockByPair(blockerId: string, blockedId: string): Promise<UserBlock | null> {
      const [row] = await executor
        .select()
        .from(userBlocks)
        .where(
          and(eq(userBlocks.blockerId, blockerId), eq(userBlocks.blockedId, blockedId)),
        )
        .limit(1);
      return row ? mapUserBlock(row) : null;
    },

    /**
     * U32: Check whether a block exists in either direction between two users.
     * Returns true if userA blocked userB OR userB blocked userA.
     */
    async isBlockedBetween(userA: string, userB: string): Promise<boolean> {
      const [row] = await executor
        .select({ id: userBlocks.id })
        .from(userBlocks)
        .where(
          or(
            and(eq(userBlocks.blockerId, userA), eq(userBlocks.blockedId, userB)),
            and(eq(userBlocks.blockerId, userB), eq(userBlocks.blockedId, userA)),
          ),
        )
        .limit(1);
      return row !== undefined;
    },

    /** U32: List all blocks a user has placed, with the blocked user's display info. */
    async findBlocksByBlocker(blockerId: string): Promise<UserBlockWithBlockedUser[]> {
      const rows = await executor
        .select({
          id: userBlocks.id,
          blockerId: userBlocks.blockerId,
          blockedId: userBlocks.blockedId,
          createdAt: userBlocks.createdAt,
          blockedEmail: users.email,
          blockedDisplayName: customerProfiles.displayName,
          customerProfileId: customerProfiles.id,
          vendorProfileId: vendorProfiles.id,
          isSeller: vendorProfiles.isSeller,
        })
        .from(userBlocks)
        .innerJoin(users, eq(users.id, userBlocks.blockedId))
        .leftJoin(customerProfiles, eq(customerProfiles.userId, userBlocks.blockedId))
        .leftJoin(vendorProfiles, eq(vendorProfiles.userId, userBlocks.blockedId))
        .where(eq(userBlocks.blockerId, blockerId))
        .orderBy(userBlocks.createdAt);

      return rows.map((r) => {
        const roles: Array<"customer" | "vendor" | "seller"> = [];
        if (r.customerProfileId) roles.push("customer");
        if (r.vendorProfileId) roles.push("vendor");
        if (r.isSeller) roles.push("seller");
        if (roles.length === 0) roles.push("customer");

        return {
          id: r.id,
          blockerId: r.blockerId,
          blockedId: r.blockedId,
          createdAt: r.createdAt,
          blockedDisplayName: r.blockedDisplayName ?? "Servyn Member",
          blockedEmail: r.blockedEmail,
          blockedRoles: roles,
        };
      });
    },
  };
}

export type MessagingRepository = ReturnType<typeof createMessagingRepository>;
