import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@servyn/db";
import { createReviewsService } from "@servyn/domain-reviews";
import { VendorReplySchema } from "@servyn/shared";
import { requireRole } from "@/lib/auth";
import { appErrorResponse, createApiLogger, enforceRateLimit } from "@/lib/api-guard";

const logger = createApiLogger("api.reviews.vendor-reply");

/** POST /api/v1/reviews/[id]/vendor-reply — vendor posts or edits a reply. */
export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  try {
    const gate = await requireRole("vendor", { returnTo: "/" });
    if (!gate.allowed) {
      return NextResponse.json(
        { ok: false, error: { code: "FORBIDDEN", message: "Vendor access required." } },
        { status: 403 },
      );
    }

    const vendorId = gate.session.identity.vendorProfile?.id as string | undefined;
    if (!vendorId) {
      return NextResponse.json(
        { ok: false, error: { code: "FORBIDDEN", message: "No vendor profile found." } },
        { status: 403 },
      );
    }

    const rateLimited = await enforceRateLimit("api", vendorId);
    if (rateLimited) return rateLimited;

    const { id: reviewId } = await context.params;
    const body: unknown = await req.json().catch(() => null);
    const parsed = VendorReplySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { ok: false, error: { code: "VALIDATION_ERROR", message: "Reply must be 1–1000 characters." } },
        { status: 400 },
      );
    }

    const db = getDb();
    const service = createReviewsService(db);
    const updated = await service.postVendorReply({
      reviewId,
      vendorId,
      reply: parsed.data.reply,
    });

    logger.info("vendor reply posted", { reviewId, vendorId });
    return NextResponse.json({ ok: true, data: { id: updated.id as string } });
  } catch (err) {
    return appErrorResponse(err);
  }
}
