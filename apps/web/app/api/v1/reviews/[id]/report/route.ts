import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@servyn/db";
import { createReviewsService } from "@servyn/domain-reviews";
import { ReportReviewSchema } from "@servyn/shared";
import { requireAuth } from "@/lib/auth";
import { appErrorResponse, createApiLogger, enforceRateLimit } from "@/lib/api-guard";

const logger = createApiLogger("api.reviews.report");

/** POST /api/v1/reviews/[id]/report — any authenticated user can report a review. */
export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  try {
    const session = await requireAuth();
    const reporterId = session.identity.user.id as string;

    const rateLimited = await enforceRateLimit("api", reporterId);
    if (rateLimited) return rateLimited;

    const { id: reviewId } = await context.params;
    const body: unknown = await req.json().catch(() => null);
    const parsed = ReportReviewSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { ok: false, error: { code: "VALIDATION_ERROR", message: "Invalid report data." } },
        { status: 400 },
      );
    }

    const db = getDb();
    const service = createReviewsService(db);
    await service.reportReview({
      reviewId,
      reporterId,
      reason: parsed.data.reason,
    });

    logger.info("review reported", { reviewId, reporterId, reason: parsed.data.reason });
    return NextResponse.json({ ok: true });
  } catch (err) {
    return appErrorResponse(err);
  }
}
