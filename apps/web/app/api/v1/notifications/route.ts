import "server-only";
import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { appErrorResponse, enforceRateLimit } from "@/lib/api-guard";
import { getDb } from "@servyn/db";
import { createNotificationsRepository } from "@servyn/domain-notifications";
import { asUserId } from "@servyn/core";

/** GET /api/v1/notifications?limit=20&before=<iso> — paginated in-app notifications. */
export async function GET(req: Request): Promise<NextResponse> {
  const session = await requireAuth();
  const rateLimited = await enforceRateLimit("api", session.identity.user.id as string);
  if (rateLimited) return rateLimited;

  try {
    const { searchParams } = new URL(req.url);
    const rawLimit = parseInt(searchParams.get("limit") ?? "20", 10);
    const limit = isNaN(rawLimit) ? 20 : Math.min(Math.max(rawLimit, 1), 50);
    const before = searchParams.get("before") ?? undefined;

    const db = getDb();
    const repo = createNotificationsRepository(db);
    const userId = asUserId(session.identity.user.id as string);
    const items = await repo.findPagedByUserId(userId, { limit: limit + 1, before });

    const hasMore = items.length > limit;
    const page = hasMore ? items.slice(0, limit) : items;
    const nextCursor = hasMore ? (page[page.length - 1]?.createdAt.toISOString() ?? null) : null;

    return NextResponse.json({
      ok: true,
      data: {
        items: page.map((n) => ({
          id: n.id,
          channel: n.channel,
          type: n.type,
          title: n.payload.title,
          body: n.payload.body,
          url: n.payload.url,
          readAt: n.readAt?.toISOString() ?? null,
          createdAt: n.createdAt.toISOString(),
        })),
        nextCursor,
      },
    });
  } catch (err) {
    return appErrorResponse(err);
  }
}
