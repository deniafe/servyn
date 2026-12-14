import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@servyn/db";
import { createReviewsRepository } from "@servyn/domain-reviews";
import { requireAdminPermission } from "@/lib/auth";
import { appErrorResponse, createApiLogger } from "@/lib/api-guard";
import type { ReviewModerationState } from "@servyn/domain-reviews";

const logger = createApiLogger("api.admin.reviews");

/** GET /api/v1/admin/reviews — paginated moderation queue (admin only). */
export async function GET(req: NextRequest): Promise<NextResponse> {
  try {
    const gate = await requireAdminPermission("admin.reviews.moderate");
    if (!gate.allowed) {
      return NextResponse.json(
        { ok: false, error: { code: "FORBIDDEN", message: "Admin access required." } },
        { status: 403 },
      );
    }

    const url = new URL(req.url);
    const stateParam = url.searchParams.get("state");
    const cursor = url.searchParams.get("cursor");
    const limit = Math.min(parseInt(url.searchParams.get("limit") ?? "25", 10), 100);

    const validStates: Array<ReviewModerationState> = ["pending", "published", "hidden"];
    const state =
      stateParam && validStates.includes(stateParam as ReviewModerationState)
        ? (stateParam as ReviewModerationState)
        : null;

    const db = getDb();
    const repo = createReviewsRepository(db);
    const reviews = await repo.findAllForModeration({ state, cursor, limit: limit + 1 });

    const hasMore = reviews.length > limit;
    const items = hasMore ? reviews.slice(0, limit) : reviews;
    const nextCursor =
      hasMore && items.length > 0
        ? (items[items.length - 1]?.createdAt.toISOString() ?? null)
        : null;

    const data = items.map((r) => ({
      id: r.id as string,
      bookingId: r.bookingId as string | null,
      rating: r.rating,
      body: r.body,
      moderationState: r.moderationState,
      createdAt: r.createdAt.toISOString(),
      vendorReply: r.vendorReply,
      vendorRepliedAt: r.vendorRepliedAt?.toISOString() ?? null,
      // vendorName populated via join — left as placeholder, resolved in the page component
      vendorName: "",
      reportCount: 0,
    }));

    logger.info("admin reviews fetched", { count: data.length, state });
    return NextResponse.json({ ok: true, data: { items: data, nextCursor } });
  } catch (err) {
    return appErrorResponse(err);
  }
}
