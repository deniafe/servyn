import { sql } from "drizzle-orm";
import { boolean, check, index, jsonb, pgTable, text, timestamp, unique } from "drizzle-orm/pg-core";
import { users } from "./identity";

// ── conversations ─────────────────────────────────────────────────────────────
export const conversations = pgTable(
  "conversations",
  {
    id: text("id").primaryKey(), // ULID
    bookingId: text("booking_id"), // exactly one of bookingId / orderId is set
    orderId: text("order_id"),
    // U32: retention hold flag — prevents auto-purge when dispute/safeguarding is open
    retentionHeld: boolean("retention_held").notNull().default(false),
    // U32: timestamp set by the nightly purge job after messages are redacted
    purgedAt: timestamp("purged_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("conversations_booking_id_idx").on(t.bookingId),
    index("conversations_order_id_idx").on(t.orderId),
    check(
      "conversations_booking_or_order_check",
      sql`(${t.bookingId} IS NOT NULL AND ${t.orderId} IS NULL) OR (${t.bookingId} IS NULL AND ${t.orderId} IS NOT NULL)`,
    ),
  ],
);

export type ConversationRow = typeof conversations.$inferSelect;
export type NewConversationRow = typeof conversations.$inferInsert;

// ── messages ──────────────────────────────────────────────────────────────────
// Append-only: no UPDATE/DELETE exposed at the repository layer.
// Redaction is a dedicated transition (`redact`) that sets body to null
// and redacted = true; it never deletes the row.
export const messages = pgTable(
  "messages",
  {
    id: text("id").primaryKey(), // ULID
    conversationId: text("conversation_id")
      .notNull()
      .references(() => conversations.id),
    senderId: text("sender_id")
      .notNull()
      .references(() => users.id),
    body: text("body"), // null when redacted
    attachments: jsonb("attachments"), // parsed with MessageAttachmentsSchema at repo
    redacted: boolean("redacted").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("messages_conversation_id_idx").on(t.conversationId),
    index("messages_created_at_idx").on(t.createdAt),
  ],
);

export type MessageRow = typeof messages.$inferSelect;
export type NewMessageRow = typeof messages.$inferInsert;

// ── user_reports ──────────────────────────────────────────────────────────────
// U32: Abuse reports submitted by users against vendors, listings, reviews, messages, or users.
export const userReports = pgTable(
  "user_reports",
  {
    id: text("id").primaryKey(), // ULID
    reporterId: text("reporter_id")
      .notNull()
      .references(() => users.id),
    subjectKind: text("subject_kind")
      .notNull()
      .$type<"vendor" | "listing" | "review" | "message" | "user">(),
    subjectId: text("subject_id").notNull(),
    reason: text("reason")
      .notNull()
      .$type<
        | "spam"
        | "misleading"
        | "offensive"
        | "fake"
        | "inappropriate_content"
        | "harassment"
        | "other"
      >(),
    detail: text("detail"),
    state: text("state")
      .notNull()
      .default("open")
      .$type<"open" | "reviewed" | "dismissed">(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("user_reports_reporter_id_idx").on(t.reporterId),
    index("user_reports_subject_idx").on(t.subjectKind, t.subjectId),
    index("user_reports_state_idx").on(t.state),
    check(
      "user_reports_subject_kind_check",
      sql`${t.subjectKind} IN ('vendor', 'listing', 'review', 'message', 'user')`,
    ),
    check(
      "user_reports_reason_check",
      sql`${t.reason} IN ('spam', 'misleading', 'offensive', 'fake', 'inappropriate_content', 'harassment', 'other')`,
    ),
    check(
      "user_reports_state_check",
      sql`${t.state} IN ('open', 'reviewed', 'dismissed')`,
    ),
  ],
);

export type UserReportRow = typeof userReports.$inferSelect;
export type NewUserReportRow = typeof userReports.$inferInsert;

// ── user_blocks ───────────────────────────────────────────────────────────────
// U32: Bidirectional block records. Stored unidirectionally; enforcement checks both directions.
export const userBlocks = pgTable(
  "user_blocks",
  {
    id: text("id").primaryKey(), // ULID
    blockerId: text("blocker_id")
      .notNull()
      .references(() => users.id),
    blockedId: text("blocked_id")
      .notNull()
      .references(() => users.id),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    unique("user_blocks_pair_unique").on(t.blockerId, t.blockedId),
    index("user_blocks_blocker_id_idx").on(t.blockerId),
    index("user_blocks_blocked_id_idx").on(t.blockedId),
  ],
);

export type UserBlockRow = typeof userBlocks.$inferSelect;
export type NewUserBlockRow = typeof userBlocks.$inferInsert;
