import "server-only";
import { NextResponse } from "next/server";
import { createLogger } from "@servyn/observability";
import { requireAuth } from "@/lib/auth";
import { appErrorResponse } from "@/lib/api-guard";
import { previewRefund } from "@/lib/booking-service";

const logger = createLogger({ service: "web", module: "api.bookings.refund-preview" });

/** Exact refund a hypothetical cancel would receive right now (pinned policy). */
export async function GET(
  _req: Request,
  ctx: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const session = await requireAuth();
  const { id } = await ctx.params;

  const vendorId = session.identity.vendorProfile?.id as string | undefined;

  try {
    const preview = await previewRefund(id, {
      userId: session.identity.user.id as string,
      vendorId,
    });
    return NextResponse.json({ ok: true, data: preview });
  } catch (err) {
    logger.warn("refund preview failed", {
      bookingId: id,
      error: err instanceof Error ? err.message : String(err),
    });
    return appErrorResponse(err);
  }
}
