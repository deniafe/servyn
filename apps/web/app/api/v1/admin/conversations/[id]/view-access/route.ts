import "server-only";
import { NextRequest, NextResponse } from "next/server";
import { asc, eq, getDb, liveConversations, liveMessages } from "@servyn/db";
import { createMessagingRepository } from "@servyn/domain-messaging";
import { createAdminRepository } from "@servyn/domain-admin";
import { asConversationId } from "@servyn/core";
import { createLogger } from "@servyn/observability";
import { appErrorResponse } from "@/lib/api-guard";
import { requireAdminApi } from "@/lib/admin-auth";

const logger = createLogger({ service: "web", module: "api.admin.conversations.view-access" });

/**
 * POST /api/v1/admin/conversations/[id]/view-access
 * Records that an admin viewed a reported conversation. Called when the
 * AdminReportedConversationSheet opens. Returns the last 50 messages.
 */
export async function POST(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const gate = await requireAdminApi(["admin.safety.manage", "admin.disputes.resolve"]);
  if (!gate.ok) return gate.response;

  const { id: conversationId } = await context.params;

  try {
    const db = getDb();
    const messagingRepo = createMessagingRepository(db);

    const conversation = await messagingRepo.findConversationById(asConversationId(conversationId));
    if (!conversation) {
      const [liveConv] = await db
        .select()
        .from(liveConversations)
        .where(eq(liveConversations.id, conversationId))
        .limit(1);

      if (!liveConv) {
        return NextResponse.json(
          { ok: false, error: { code: "NOT_FOUND", message: "Conversation not found." } },
          { status: 404 },
        );
      }

      const liveMsgRows = await db
        .select()
        .from(liveMessages)
        .where(eq(liveMessages.conversationId, conversationId))
        .orderBy(asc(liveMessages.createdAt))
        .limit(50);

      await createAdminRepository(db).insertAuditLogEntry({
        actorId: gate.session.identity.user.id,
        action: "admin.conversation.viewed",
        resourceType: "conversation",
        resourceId: conversationId,
        metadata: { messageCount: liveMsgRows.length, source: "live_conversations" },
        at: Date.now(),
      });

      return NextResponse.json({
        ok: true,
        data: {
          conversationId,
          bookingId: null,
          orderId: null,
          retentionHeld: false,
          messages: liveMsgRows.map((m) => ({
            id: m.id,
            senderId: m.senderUserId ?? m.senderRole,
            body: m.body,
            redacted: m.body === "[Message redacted by Servyn moderation]",
            createdAt: m.createdAt.toISOString(),
          })),
        },
      });
    }

    const messages = await messagingRepo.findMessagesByConversationIdLimit(
      asConversationId(conversationId),
      50,
    );

    // Write access audit log — required for the "audit log of who viewed what" guarantee
    await createAdminRepository(db).insertAuditLogEntry({
      actorId: gate.session.identity.user.id,
      action: "admin.conversation.viewed",
      resourceType: "conversation",
      resourceId: conversationId,
      metadata: { messageCount: messages.length },
      at: Date.now(),
    });

    logger.info("admin_conversation_viewed", {
      conversationId,
      actorId: gate.session.identity.user.id,
      messageCount: messages.length,
    });

    return NextResponse.json({
      ok: true,
      data: {
        conversationId,
        bookingId: conversation.bookingId ? String(conversation.bookingId) : null,
        orderId: conversation.orderId ? String(conversation.orderId) : null,
        retentionHeld: conversation.retentionHeld,
        messages: messages.map((m) => ({
          id: String(m.id),
          senderId: String(m.senderId),
          body: m.body,
          redacted: m.redacted,
          createdAt: m.createdAt.toISOString(),
        })),
      },
    });
  } catch (err) {
    logger.error("admin_view_access_error", {
      conversationId,
      actorId: gate.session.identity.user.id,
      error: err instanceof Error ? err.message : String(err),
    });
    return appErrorResponse(err);
  }
}
