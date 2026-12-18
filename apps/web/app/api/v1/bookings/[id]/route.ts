import "server-only";
import { NextRequest, NextResponse } from "next/server";
import { createLogger } from "@servyn/observability";
import { asBookingId } from "@servyn/core";
import { getDb } from "@servyn/db";
import { createBookingRepository } from "@servyn/domain-booking";
import { BookingActionSchema } from "@servyn/shared";
import { requireAuth } from "@/lib/auth";
import { enforceRateLimit, appErrorResponse } from "@/lib/api-guard";
import { performBookingAction, type ActionActor } from "@/lib/booking-service";

const logger = createLogger({ service: "web", module: "api.bookings.action" });

export async function POST(
  req: NextRequest,
  ctx: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const session = await requireAuth();
  if (session.impersonatedBy) {
    return NextResponse.json(
      { ok: false, error: { code: "IMPERSONATION_READ_ONLY", message: "Actions are disabled while impersonating a user." } },
      { status: 403 },
    );
  }
  const rateLimited = await enforceRateLimit("api", session.identity.user.id as string);
  if (rateLimited) return rateLimited;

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

  const parsed = BookingActionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: "VALIDATION_ERROR",
          message: parsed.error.issues[0]?.message ?? "Invalid action.",
        },
      },
      { status: 422 },
    );
  }

  // Resolve the actor: the session's vendor profile when it owns the booking,
  // otherwise the customer.
  const booking = await createBookingRepository(getDb()).findBookingById(asBookingId(id));
  if (!booking) {
    return NextResponse.json(
      { ok: false, error: { code: "NOT_FOUND", message: "Booking not found." } },
      { status: 404 },
    );
  }
  const vendorProfile = session.identity.vendorProfile;
  const actor: ActionActor =
    vendorProfile && booking.vendorId === vendorProfile.id
      ? {
          kind: "vendor",
          userId: session.identity.user.id as string,
          vendorId: vendorProfile.id as string,
        }
      : { kind: "customer", userId: session.identity.user.id as string };
  try {
    const result = await performBookingAction(id, parsed.data, actor);
    logger.info("booking action applied", {
      bookingId: id,
      action: parsed.data.action,
      status: result.booking.status,
    });
    return NextResponse.json({
      ok: true,
      data: {
        status: result.booking.status,
        scheduledAt: result.booking.scheduledAt.toISOString(),
        refundMinor: result.refundMinor,
      },
    });
  } catch (err) {
    logger.warn("booking action failed", {
      bookingId: id,
      action: parsed.data.action,
      error: err instanceof Error ? err.message : String(err),
    });
    return appErrorResponse(err);
  }
}
