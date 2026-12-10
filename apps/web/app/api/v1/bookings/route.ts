import "server-only";
import { NextRequest, NextResponse } from "next/server";
import { createLogger } from "@servyn/observability";
import { CreateBookingSchema } from "@servyn/shared";
import { requireAuth } from "@/lib/auth";
import { enforceRateLimit, appErrorResponse } from "@/lib/api-guard";
import { createBookingOrchestrated } from "@/lib/booking-service";

const logger = createLogger({ service: "web", module: "api.bookings.create" });

export async function POST(req: NextRequest): Promise<NextResponse> {
  const session = await requireAuth();
  const rateLimited = await enforceRateLimit("api", session.identity.user.id as string);
  if (rateLimited) return rateLimited;

  const idempotencyKey = req.headers.get("Idempotency-Key");
  if (!idempotencyKey || idempotencyKey.length < 8) {
    return NextResponse.json(
      { ok: false, error: { code: "VALIDATION_ERROR", message: "Idempotency-Key header required." } },
      { status: 400 },
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { ok: false, error: { code: "VALIDATION_ERROR", message: "Invalid JSON." } },
      { status: 400 },
    );
  }

  const parsed = CreateBookingSchema.safeParse(body);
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
    const result = await createBookingOrchestrated(
      session.identity.user.id as string,
      parsed.data,
      { idempotencyKey },
    );
    logger.info("booking created", {
      bookingId: result.bookingId,
      customerId: session.identity.user.id,
      status: result.status,
      replayed: result.replayed,
    });
    return NextResponse.json({ ok: true, data: result }, { status: result.replayed ? 200 : 201 });
  } catch (err) {
    logger.error("booking create failed", {
      customerId: session.identity.user.id,
      error: err instanceof Error ? err.message : String(err),
    });
    return appErrorResponse(err);
  }
}
