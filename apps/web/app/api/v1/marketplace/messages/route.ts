import { NextResponse } from "next/server";
import { z } from "zod";
import { asConversationId, asOrderId, asUserId } from "@servyn/core";
import { eq, getDb, liveConversations, liveMessages } from "@servyn/db";
import { createCommerceRepository } from "@servyn/domain-commerce";
import { createMessagingRepository } from "@servyn/domain-messaging";
import { getCurrentIdentity } from "@/lib/auth";

const SendMessageSchema = z.object({
  conversationId: z.string().min(1),
  senderRole: z.enum(["customer", "provider"]).optional(),
  text: z.string().trim().min(1).max(2000),
});

export async function POST(request: Request): Promise<NextResponse> {
  const current = await getCurrentIdentity();
  if (!current) {
    return NextResponse.json(
      { ok: false, error: { code: "UNAUTHORIZED", message: "Sign in required" } },
      { status: 401 },
    );
  }
  if (current.impersonatedBy) {
    return NextResponse.json(
      { ok: false, error: { code: "FORBIDDEN", message: "This action is disabled during read-only impersonation." } },
      { status: 403 },
    );
  }

  const body: unknown = await request.json().catch(() => null);
  const parsed = SendMessageSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: { code: "VALIDATION_ERROR", message: "Invalid message" } },
      { status: 400 },
    );
  }

  const user = current.identity.user;

  try {
    const db = getDb();
    const [conv] = await db
      .select()
      .from(liveConversations)
      .where(eq(liveConversations.id, parsed.data.conversationId))
      .limit(1);

    if (!conv) {
      // Fallback: check order-linked `conversations` table
      const messagingRepo = createMessagingRepository(db);
      const orderConv = await messagingRepo.findConversationById(
        asConversationId(parsed.data.conversationId),
      );
      if (!orderConv || !orderConv.orderId) {
        return NextResponse.json(
          { ok: false, error: { code: "NOT_FOUND", message: "Conversation not found" } },
          { status: 404 },
        );
      }
      const order = await createCommerceRepository(db).findOrderById(
        asOrderId(String(orderConv.orderId)),
      );
      if (
        !order ||
        (String(order.customerId) !== user.id && String(order.sellerId) !== user.id)
      ) {
        return NextResponse.json(
          { ok: false, error: { code: "FORBIDDEN", message: "Not part of this conversation" } },
          { status: 403 },
        );
      }
      const otherId = String(order.customerId) === user.id ? String(order.sellerId) : String(order.customerId);
      const blocked = await messagingRepo.isBlockedBetween(user.id, otherId);
      if (blocked) {
        return NextResponse.json(
          { ok: false, error: { code: "USER_BLOCKED", message: "You cannot message this user." } },
          { status: 403 },
        );
      }
      const msg = await messagingRepo.insertMessage({
        conversationId: orderConv.id,
        senderId: asUserId(user.id),
        body: parsed.data.text,
      });
      const senderRole = String(order.sellerId) === user.id ? "provider" : "customer";
      const safeSenderName =
        senderRole === "provider"
          ? (current.identity.vendorProfile?.businessName ?? "Seller")
          : (current.identity.customerProfile?.displayName ?? "Customer");
      return NextResponse.json({
        ok: true,
        message: {
          id: String(msg.id),
          sender: senderRole,
          senderName: safeSenderName,
          text: parsed.data.text,
          at: msg.createdAt.toISOString(),
        },
      });
    }

    if (conv.customerUserId !== user.id && conv.providerUserId !== user.id) {
      return NextResponse.json(
        { ok: false, error: { code: "FORBIDDEN", message: "Not part of this conversation" } },
        { status: 403 },
      );
    }

    // U32: Block enforcement — prevent sending if either party has blocked the other
    const otherUserId =
      conv.customerUserId === user.id ? conv.providerUserId : conv.customerUserId;
    if (otherUserId && otherUserId !== user.id) {
      const isBlocked = await createMessagingRepository(db).isBlockedBetween(
        user.id,
        otherUserId,
      );
      if (isBlocked) {
        return NextResponse.json(
          { ok: false, error: { code: "USER_BLOCKED", message: "You cannot message this user." } },
          { status: 403 },
        );
      }
    }

    const senderRole: "customer" | "provider" =
      conv.providerUserId && conv.providerUserId === user.id
        ? "provider"
        : (parsed.data.senderRole ?? "customer");

    const senderName =
      senderRole === "provider" ? conv.providerName : conv.customerName;

    const now = new Date();
    const msgId = `msg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

    await db.insert(liveMessages).values({
      id: msgId,
      conversationId: conv.id,
      senderUserId: user.id,
      senderRole,
      senderName,
      body: parsed.data.text,
    });

    await db
      .update(liveConversations)
      .set({ updatedAt: now })
      .where(eq(liveConversations.id, conv.id));

    return NextResponse.json({
      ok: true,
      message: {
        id: msgId,
        sender: senderRole,
        senderName,
        text: parsed.data.text,
        at: now.toISOString(),
      },
    });
  } catch {
    return NextResponse.json(
      { ok: false, error: { code: "DB_ERROR", message: "Could not send message" } },
      { status: 500 },
    );
  }
}
