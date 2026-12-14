import "server-only";
import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { appErrorResponse, enforceRateLimit } from "@/lib/api-guard";
import { getDb } from "@servyn/db";
import { createNotificationsRepository } from "@servyn/domain-notifications";
import { asUserId, asNotificationId } from "@servyn/core";

/** PATCH /api/v1/notifications/[id]/read — mark a single notification read. */
export async function PATCH(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const session = await requireAuth();
  const rateLimited = await enforceRateLimit("api", session.identity.user.id as string);
  if (rateLimited) return rateLimited;

  try {
    const { id } = await params;
    const db = getDb();
    const repo = createNotificationsRepository(db);
    const userId = asUserId(session.identity.user.id as string);

    // Ownership check: only mark read if the notification belongs to this user.
    const notification = await repo.findByIdForUser(asNotificationId(id), userId);
    if (!notification) {
      // Not owned by this user or doesn't exist — idempotent ok, no ID leak.
      return NextResponse.json({ ok: true });
    }

    if (notification.readAt !== null) {
      // Already read — idempotent success.
      return NextResponse.json({ ok: true });
    }

    await repo.markAsRead(asNotificationId(id));
    return NextResponse.json({ ok: true });
  } catch (err) {
    return appErrorResponse(err);
  }
}
