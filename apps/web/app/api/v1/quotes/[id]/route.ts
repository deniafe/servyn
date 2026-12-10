import "server-only";
import { NextRequest, NextResponse } from "next/server";
import { createLogger } from "@servyn/observability";
import { QuoteBuildSchema } from "@servyn/shared";
import { requireRole } from "@/lib/auth";
import { enforceRateLimit, appErrorResponse } from "@/lib/api-guard";
import { buildOrDeclineQuote } from "@/lib/booking-service";

const logger = createLogger({ service: "web", module: "api.quotes.build" });

/** Vendor builds (or declines) a quote. */
export async function PATCH(
  req: NextRequest,
  ctx: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const gate = await requireRole("vendor", { requireMfa: false });
  if (!gate.allowed) {
    return NextResponse.json({ ok: false, error: { code: "FORBIDDEN" } }, { status: 403 });
  }
  const rateLimited = await enforceRateLimit("api", gate.session.identity.user.id as string);
  if (rateLimited) return rateLimited;

  const vendor = gate.session.identity.vendorProfile;
  if (!vendor) {
    return NextResponse.json(
      { ok: false, error: { code: "NOT_FOUND", message: "Vendor profile not found." } },
      { status: 404 },
    );
  }

  const { id } = await ctx.params;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { ok: false, error: { code: "VALIDATION_ERROR", message: "Invalid JSON." } },
      { status: 400 },
    );
  }

  const parsed = QuoteBuildSchema.safeParse(body);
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
    await buildOrDeclineQuote(vendor.id as string, id, parsed.data);
    logger.info("quote built", { quoteId: id, vendorId: vendor.id });
    return NextResponse.json({ ok: true });
  } catch (err) {
    logger.warn("quote build failed", {
      quoteId: id,
      error: err instanceof Error ? err.message : String(err),
    });
    return appErrorResponse(err);
  }
}
