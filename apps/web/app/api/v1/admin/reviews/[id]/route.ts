import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@servyn/db";
import { createReviewsService } from "@servyn/domain-reviews";
import { AdminModerationPatchSchema } from "@servyn/shared";
import { requireAdminPermission } from "@/lib/auth";
import { appErrorResponse, createApiLogger } from "@/lib/api-guard";

const logger = createApiLogger("api.admin.reviews.patch");

/** PATCH /api/v1/admin/reviews/[id] — publish or hide a review. */
export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  try {
    const gate = await requireAdminPermission("admin.reviews.moderate");
    if (!gate.allowed) {
      return NextResponse.json(
        { ok: false, error: { code: "FORBIDDEN", message: "Admin access required." } },
        { status: 403 },
      );
    }

    const adminUserId = gate.session.identity.user.id as string;
    const { id: reviewId } = await context.params;
    const body: unknown = await req.json().catch(() => null);
    const parsed = AdminModerationPatchSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { ok: false, error: { code: "VALIDATION_ERROR", message: "State must be published or hidden." } },
        { status: 400 },
      );
    }

    const db = getDb();
    const service = createReviewsService(db);
    const updated = await service.updateModerationState({
      id: reviewId,
      newState: parsed.data.state,
      adminUserId,
    });

    logger.info("review moderation updated", {
      reviewId,
      newState: parsed.data.state,
      adminUserId,
    });
    return NextResponse.json({ ok: true, data: { id: updated.id as string, moderationState: updated.moderationState } });
  } catch (err) {
    return appErrorResponse(err);
  }
}
