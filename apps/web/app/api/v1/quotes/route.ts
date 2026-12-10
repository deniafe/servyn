import "server-only";
import { NextRequest, NextResponse } from "next/server";
import { createLogger } from "@servyn/observability";
import { QuoteCreateSchema } from "@servyn/shared";
import { requireAuth } from "@/lib/auth";
import { enforceRateLimit, appErrorResponse } from "@/lib/api-guard";
import { createQuoteOrchestrated } from "@/lib/booking-service";

const logger = createLogger({ service: "web", module: "api.quotes.create" });

export async function POST(req: NextRequest): Promise<NextResponse> {
  const session = await requireAuth();
  const rateLimited = await enforceRateLimit("api", session.identity.user.id as string);
  if (rateLimited) return rateLimited;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { ok: false, error: { code: "VALIDATION_ERROR", message: "Invalid JSON." } },
      { status: 400 },
    );
  }

  const parsed = QuoteCreateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: "VALIDATION_ERROR",
          message: parsed.error.issues[0]?.message ?? "Invalid payload.",
        },
      },
      { status: 422 },
    );
  }

  try {
    const result = await createQuoteOrchestrated(
      session.identity.user.id as string,
      parsed.data,
    );
    logger.info("quote request created", {
      quoteId: result.quoteId,
      customerId: session.identity.user.id,
    });
    return NextResponse.json({ ok: true, data: result }, { status: 201 });
  } catch (err) {
    logger.error("quote request failed", {
      customerId: session.identity.user.id,
      error: err instanceof Error ? err.message : String(err),
    });
    return appErrorResponse(err);
  }
}
