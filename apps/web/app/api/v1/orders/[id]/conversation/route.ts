import "server-only";
import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@servyn/db";
import { createCommerceRepository } from "@servyn/domain-commerce";
import { createMessagingRepository } from "@servyn/domain-messaging";
import type { Message } from "@servyn/domain-messaging";
import { asOrderId, asUserId } from "@servyn/core";
import { createLogger } from "@servyn/observability";
import { appErrorResponse } from "@/lib/api-guard";
import { requireAuth } from "@/lib/auth";
import { resolveOrderChatSenderName } from "@/lib/order-status";

const logger = createLogger({ service: "web", module: "api.orders.conversation" });

/** GET /api/v1/orders/[id]/conversation — get-or-create order conversation */
export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const session = await requireAuth();
  const { id } = await context.params;
  const userId = asUserId(session.identity.user.id);

  try {
    const db = getDb();
    const commerceRepo = createCommerceRepository(db);
    const messagingRepo = createMessagingRepository(db);

    const order = await commerceRepo.findOrderById(asOrderId(id));
    if (
      !order ||
      (String(order.customerId) !== String(userId) && String(order.sellerId) !== String(userId))
    ) {
      return NextResponse.json(
        { ok: false, error: { code: "NOT_FOUND", message: "Order not found." } },
        { status: 404 },
      );
    }

    let conversation = await messagingRepo.findConversationByOrderId(order.id);
    if (!conversation) {
      conversation = await messagingRepo.insertConversation({ orderId: String(order.id) });
    }

    const rawMessages = await messagingRepo.findMessagesByConversationId(conversation.id);

    // Resolve sender display names (privacy-safe: never exposes email local-parts)
    const senderCache = new Map<string, string>();
    const messages = await Promise.all(
      rawMessages.map(async (msg: Message) => ({
        id: String(msg.id),
        conversationId: String(msg.conversationId),
        senderId: String(msg.senderId),
        senderName: await resolveOrderChatSenderName(
          db,
          String(msg.senderId),
          String(userId),
          senderCache,
        ),
        body: msg.body,
        redacted: msg.redacted,
        createdAt: msg.createdAt.toISOString(),
      })),
    );

    return NextResponse.json({
      ok: true,
      data: {
        conversationId: String(conversation.id),
        orderId: String(order.id),
        messages,
        createdAt: conversation.createdAt.toISOString(),
      },
    });
  } catch (err) {
    logger.error("conversation_get_error", {
      id,
      userId: String(userId),
      error: err instanceof Error ? err.message : String(err),
    });
    return appErrorResponse(err);
  }
}
