import "server-only";
import { getDb } from "@servyn/db";
import { createMessagingRepository } from "@servyn/domain-messaging";
import { asMessageId } from "@servyn/core";
import { createLogger } from "@servyn/observability";
import { inngest } from "./client";

const logger = createLogger({ service: "web", module: "inngest.messaging-retention-purge" });

const RETENTION_DAYS =
  typeof process.env["SERVYN_RETENTION_DAYS"] === "string"
    ? parseInt(process.env["SERVYN_RETENTION_DAYS"], 10) || 90
    : 90;

/**
 * U32 — Nightly message retention purge.
 *
 * Runs at 03:00 UTC. Finds conversations whose linked booking/order completed
 * more than RETENTION_DAYS ago (default 90), where:
 *   - retention_held = false (no open dispute, safeguarding report, or admin hold)
 *   - purged_at IS NULL (not already purged)
 *
 * For each eligible conversation: redacts all non-redacted messages in-place
 * (body → null, redacted → true), then stamps purged_at on the conversation.
 *
 * Messages rows are never deleted — append-only architecture is preserved.
 * This satisfies UK GDPR right-to-erasure for message content while keeping
 * the structural record for audit and dispute history.
 */
export const messagingRetentionPurge = inngest.createFunction(
  { id: "messaging.retention-purge" },
  { cron: "0 3 * * *" },
  async ({ step }) => {
    const eligibleIds = await step.run("find-eligible-conversations", async () => {
      const db = getDb();
      const repo = createMessagingRepository(db);
      const ids = await repo.findConversationsEligibleForPurge(RETENTION_DAYS);
      logger.info("retention_purge_eligible", { count: ids.length, retentionDays: RETENTION_DAYS });
      return ids.map((id) => String(id));
    });

    if (eligibleIds.length === 0) {
      return { purged: 0, retentionDays: RETENTION_DAYS };
    }

    const results = await step.run("purge-conversations", async () => {
      const db = getDb();
      const repo = createMessagingRepository(db);
      let purgedConversations = 0;
      let redactedMessages = 0;
      let errorCount = 0;

      for (const conversationIdStr of eligibleIds) {
        try {
          const { asConversationId } = await import("@servyn/core");
          const conversationId = asConversationId(conversationIdStr);
          const msgs = await repo.findMessagesByConversationId(conversationId);

          for (const msg of msgs) {
            if (!msg.redacted) {
              try {
                await repo.redactMessage(asMessageId(String(msg.id)));
                redactedMessages++;
              } catch (msgErr) {
                errorCount++;
                logger.warn("retention_purge_message_error", {
                  conversationId: conversationIdStr,
                  messageId: String(msg.id),
                  error: msgErr instanceof Error ? msgErr.message : String(msgErr),
                });
              }
            }
          }

          await repo.markConversationPurged(conversationId);
          purgedConversations++;
        } catch (convErr) {
          errorCount++;
          logger.warn("retention_purge_conversation_error", {
            conversationId: conversationIdStr,
            error: convErr instanceof Error ? convErr.message : String(convErr),
          });
        }
      }

      return { purgedConversations, redactedMessages, errorCount };
    });

    logger.info("retention_purge_complete", {
      purgedConversations: results.purgedConversations,
      redactedMessages: results.redactedMessages,
      errorCount: results.errorCount,
      retentionDays: RETENTION_DAYS,
    });

    return {
      purged: results.purgedConversations,
      redacted: results.redactedMessages,
      errors: results.errorCount,
      retentionDays: RETENTION_DAYS,
    };
  },
);
