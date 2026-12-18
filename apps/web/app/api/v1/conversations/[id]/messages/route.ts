import "server-only";
import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@servyn/db";
import { createCommerceRepository } from "@servyn/domain-commerce";
import { createMessagingRepository } from "@servyn/domain-messaging";
import type { Message } from "@servyn/domain-messaging";
import { asUserId, asConversationId, asOrderId } from "@servyn/core";
import { SendMessageInputSchema } from "@servyn/shared";
import { createLogger } from "@servyn/observability";
import { appErrorResponse, enforceRateLimit } from "@/lib/api-guard";
import { requireAuth } from "@/lib/auth";
import { resolveOrderChatSenderName } from "@/lib/order-status";
import { inngest } from "@/inngest/client";

const logger = createLogger({ service: "web", module: "api.conversations.messages" });

/** POST /api/v1/conversations/[id]/messages — send a message */
export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const session = await requireAuth();
  if (session.impersonatedBy) {
    return NextResponse.json(
      { ok: false, error: { code: "IMPERSONATION_READ_ONLY", message: "Actions are disabled while impersonating a user." } },
      { status: 403 },
    );
  }
  const { id } = await context.params;
  const userId = asUserId(session.identity.user.id);

  const rl = await enforceRateLimit("api", session.identity.user.id);
  if (rl) return rl;

  const body: unknown = await req.json().catch(() => ({}));
  const parsed = SendMessageInputSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: { code: "VALIDATION_ERROR", message: "Message body is required." } },
      { status: 400 },
    );
  }

  try {
    const db = getDb();
    const messagingRepo = createMessagingRepository(db);
    const commerceRepo = createCommerceRepository(db);

    const conversation = await messagingRepo.findConversationById(asConversationId(id));
    if (!conversation) {
      return NextResponse.json(
        { ok: false, error: { code: "NOT_FOUND", message: "Conversation not found." } },
        { status: 404 },
      );
    }

    // Verify caller is a party to the linked order
    if (!conversation.orderId) {
      return NextResponse.json(
        { ok: false, error: { code: "FORBIDDEN", message: "This conversation is not linked to an order." } },
        { status: 403 },
      );
    }

    const order = await commerceRepo.findOrderById(asOrderId(String(conversation.orderId)));
    if (
      !order ||
      (String(order.customerId) !== String(userId) && String(order.sellerId) !== String(userId))
    ) {
      return NextResponse.json(
        { ok: false, error: { code: "FORBIDDEN", message: "Access denied." } },
        { status: 403 },
      );
    }

    // U32: Block enforcement — prevent sending if either party has blocked the other
    const otherPartyId =
      String(order.customerId) === String(userId)
        ? String(order.sellerId)
        : String(order.customerId);
    const isBlocked = await messagingRepo.isBlockedBetween(String(userId), otherPartyId);
    if (isBlocked) {
      return NextResponse.json(
        { ok: false, error: { code: "USER_BLOCKED", message: "You cannot message this user." } },
        { status: 403 },
      );
    }

    const message = await messagingRepo.insertMessage({
      conversationId: conversation.id,
      senderId: userId,
      body: parsed.data.body,
    });

    const senderName = "You";

    // Notify the other party
    const otherUserId =
      String(order.customerId) === String(userId)
        ? String(order.sellerId)
        : String(order.customerId);

    try {
      await inngest.send({
        name: "notification/send",
        data: {
          userId: otherUserId,
          eventType: "new_message",
          channels: ["in_app"],
          inApp: {
            title: "New message",
            body: `You have a new message about order #${String(order.id).slice(0, 8).toUpperCase()}.`,
            url: String(order.customerId) === otherUserId
              ? `/orders/${String(order.id)}`
              : `/seller/orders/${String(order.id)}`,
          },
        },
      });
    } catch (inngestErr) {
      logger.warn("message_inngest_notify_failed", {
        conversationId: id,
        error: inngestErr instanceof Error ? inngestErr.message : String(inngestErr),
      });
    }

    logger.info("message_sent", { conversationId: id, userId: String(userId) });
    return NextResponse.json({
      ok: true,
      data: {
        message: {
          id: String(message.id),
          conversationId: String(message.conversationId),
          senderId: String(message.senderId),
          senderName,
          body: message.body,
          redacted: message.redacted,
          createdAt: message.createdAt.toISOString(),
        },
      },
    });
  } catch (err) {
    logger.error("message_post_error", {
      id,
      userId: String(userId),
      error: err instanceof Error ? err.message : String(err),
    });
    return appErrorResponse(err);
  }
}

/** GET /api/v1/conversations/[id]/messages — poll messages (cursor-based) */
export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const session = await requireAuth();
  const { id } = await context.params;
  const userId = asUserId(session.identity.user.id);

  const afterParam = req.nextUrl.searchParams.get("after");

  try {
    const db = getDb();
    const messagingRepo = createMessagingRepository(db);
    const commerceRepo = createCommerceRepository(db);

    const conversation = await messagingRepo.findConversationById(asConversationId(id));
    if (!conversation || !conversation.orderId) {
      return NextResponse.json(
        { ok: false, error: { code: "NOT_FOUND", message: "Conversation not found." } },
        { status: 404 },
      );
    }

    const order = await commerceRepo.findOrderById(asOrderId(String(conversation.orderId)));
    if (
      !order ||
      (String(order.customerId) !== String(userId) && String(order.sellerId) !== String(userId))
    ) {
      return NextResponse.json(
        { ok: false, error: { code: "FORBIDDEN", message: "Access denied." } },
        { status: 403 },
      );
    }

    let allMessages = await messagingRepo.findMessagesByConversationId(conversation.id);

    if (afterParam) {
      const afterMsg = allMessages.find((m) => String(m.id) === afterParam);
      allMessages = afterMsg
        ? allMessages.filter((m) => m.createdAt.getTime() > afterMsg.createdAt.getTime())
        : [];
    }

    const senderCache = new Map<string, string>();
    const messages = await Promise.all(
      allMessages.map(async (msg: Message) => ({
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

    return NextResponse.json({ ok: true, data: { messages } });
  } catch (err) {
    logger.error("messages_get_error", {
      id,
      userId: String(userId),
      error: err instanceof Error ? err.message : String(err),
    });
    return appErrorResponse(err);
  }
}
