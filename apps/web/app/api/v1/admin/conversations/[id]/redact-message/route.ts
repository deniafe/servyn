import "server-only";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { and, eq, getDb, liveMessages } from "@servyn/db";
import { createMessagingRepository } from "@servyn/domain-messaging";
import { createAdminRepository } from "@servyn/domain-admin";
import { asMessageId } from "@servyn/core";
import { createLogger } from "@servyn/observability";
import { appErrorResponse } from "@/lib/api-guard";
import { requireAdminApi } from "@/lib/admin-auth";

const logger = createLogger({ service: "web", module: "api.admin.conversations.redact" });

const RedactMessageInputSchema = z.object({
  messageId: z.string().min(1),
  reason: z.string().min(1).max(500),
});

/** POST /api/v1/admin/conversations/[id]/redact-message */
export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const gate = await requireAdminApi(["admin.safety.manage", "admin.disputes.resolve"]);
  if (!gate.ok) return gate.response;

  const { id: conversationId } = await context.params;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { ok: false, error: { code: "VALIDATION_ERROR", message: "Invalid JSON." } },
      { status: 400 },
    );
  }

  const parsed = RedactMessageInputSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: "VALIDATION_ERROR",
          message: parsed.error.issues[0]?.message ?? "messageId and reason are required.",
        },
      },
      { status: 422 },
    );
  }

  try {
    const db = getDb();
    const messagingRepo = createMessagingRepository(db);

    const existingMessage = await messagingRepo.findMessageById(asMessageId(parsed.data.messageId));
    if (!existingMessage || String(existingMessage.conversationId) !== conversationId) {
      const [liveMsg] = await db
        .select()
        .from(liveMessages)
        .where(
          and(
            eq(liveMessages.id, parsed.data.messageId),
            eq(liveMessages.conversationId, conversationId),
          ),
        )
        .limit(1);

      if (!liveMsg) {
        return NextResponse.json(
          { ok: false, error: { code: "NOT_FOUND", message: "Message not found in this conversation." } },
          { status: 404 },
        );
      }

      await db
        .update(liveMessages)
        .set({ body: "[Message redacted by Servyn moderation]" })
        .where(eq(liveMessages.id, liveMsg.id));

      await createAdminRepository(db).insertAuditLogEntry({
        actorId: gate.session.identity.user.id,
        action: "admin.message.redact",
        resourceType: "message",
        resourceId: parsed.data.messageId,
        metadata: { conversationId, reason: parsed.data.reason, source: "live_messages" },
        at: Date.now(),
      });

      return NextResponse.json({ ok: true, data: { messageId: parsed.data.messageId } });
    }

    await messagingRepo.redactMessage(asMessageId(parsed.data.messageId));

    await createAdminRepository(db).insertAuditLogEntry({
      actorId: gate.session.identity.user.id,
      action: "admin.message.redact",
      resourceType: "message",
      resourceId: parsed.data.messageId,
      metadata: { conversationId, reason: parsed.data.reason },
      at: Date.now(),
    });

    logger.info("admin_message_redacted", {
      messageId: parsed.data.messageId,
      conversationId,
      actorId: gate.session.identity.user.id,
    });

    return NextResponse.json({ ok: true, data: { messageId: parsed.data.messageId } });
  } catch (err) {
    logger.error("admin_redact_error", {
      conversationId,
      actorId: gate.session.identity.user.id,
      error: err instanceof Error ? err.message : String(err),
    });
    return appErrorResponse(err);
  }
}
