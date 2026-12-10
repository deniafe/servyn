import "server-only";
import { NextResponse } from "next/server";
import { createLogger } from "@servyn/observability";
import { requireAuth } from "@/lib/auth";
import { enforceRateLimit, appErrorResponse } from "@/lib/api-guard";
import { acceptQuoteOrchestrated } from "@/lib/booking-service";

const logger = createLogger({ service: "web", module: "api.quotes.accept" });

/** Customer accepts a built quote → booking created (awaiting payment). */
export async function POST(
  _req: Request,
  ctx: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const session = await requireAuth();
  const rateLimited = await enforceRateLimit("api", session.identity.user.id as string);
  if (rateLimited) return rateLimited;

  const { id } = await ctx.params;
  try {
    const result = await acceptQuoteOrchestrated(
      session.identity.user.id as string,
      id,
    );
    logger.info("quote accepted → booking created", {
      quoteId: id,
      bookingId: result.bookingId,
    });
    return NextResponse.json({ ok: true, data: result }, { status: 201 });
  } catch (err) {
    logger.warn("quote accept failed", {
      quoteId: id,
      error: err instanceof Error ? err.message : String(err),
    });
    return appErrorResponse(err);
  }
}
