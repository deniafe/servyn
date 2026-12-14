import "server-only";
import { type NextRequest, NextResponse } from "next/server";
import { z } from "zod/v4";
import { getDb, bookings, bookingEvents, auditLog } from "@servyn/db";
import { eq } from "@servyn/db";
import { createBookingRepository, transition, type PolicyVersion } from "@servyn/domain-booking";
import { createLogger } from "@servyn/observability";
import { requireAdminApi } from "@/lib/admin-auth";
import { asBookingId, asPolicyVersionId, newUlid } from "@servyn/core";

const logger = createLogger({ service: "web", module: "api.admin.bookings.adjust-status" });

const VALID_BOOKING_STATUSES = [
  "requested",
  "accepted",
  "declined",
  "confirmed",
  "in_progress",
  "vendor_complete",
  "completed",
  "cancelled",
  "disputed",
  "under_review",
  "refunded",
] as const;

const BodySchema = z.object({
  targetStatus: z.enum(VALID_BOOKING_STATUSES),
  auditNote: z.string().min(1, "Audit note is required"),
});

const FALLBACK_POLICY: PolicyVersion = {
  id: asPolicyVersionId("01J8POLICYV1SEED0000000"),
  version: "1.0.0",
  cancellationRules: {
    vendorCancelPct: 100,
    customerMoreThan48hPct: 100,
    customer24to48hPct: 50,
    customerLess24hPct: 0,
  },
  refundRules: { noShowRefundPct: 0 },
  requireReacceptance: false,
  effectiveFrom: new Date(0),
  createdAt: new Date(0),
};

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const gate = await requireAdminApi("admin.bookings.manage");
  if (!gate.ok) return gate.response;
  const { session } = gate;

  const { id } = await params;
  const parsed = BodySchema.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: { code: "BAD_REQUEST", message: "targetStatus and auditNote are required" } },
      { status: 400 },
    );
  }

  const { targetStatus, auditNote } = parsed.data;
  const actorId = session.identity.user.id;
  const db = getDb();

  try {
    const bookingRepo = createBookingRepository(db);
    const booking = await bookingRepo.findBookingById(asBookingId(id));
    if (!booking) {
      return NextResponse.json(
        { ok: false, error: { code: "NOT_FOUND", message: "Booking not found" } },
        { status: 404 },
      );
    }

    const policy =
      (await bookingRepo.findPolicyVersionById(booking.policyVersionId)) ??
      (await bookingRepo.findLatestPolicyVersion()) ??
      FALLBACK_POLICY;

    const fsmResult = transition(
      booking,
      { type: "admin_override", targetStatus },
      policy,
    );
    if (!fsmResult.ok) {
      return NextResponse.json(
        { ok: false, error: { code: fsmResult.error.code, message: fsmResult.error.message } },
        { status: 409 },
      );
    }

    await db.transaction(async (tx) => {
      await tx
        .update(bookings)
        .set({ status: fsmResult.value.status, updatedAt: new Date() })
        .where(eq(bookings.id, id));

      await tx.insert(bookingEvents).values({
        id: newUlid(),
        bookingId: id,
        actorId,
        status: fsmResult.value.status,
        metadata: {
          actor: "admin",
          targetStatus: fsmResult.value.status,
          adminNote: auditNote,
          action: "admin_adjust",
        },
        at: Date.now(),
      });

      await tx.insert(auditLog).values({
        id: newUlid(),
        actorId,
        action: "booking.admin_adjust",
        resourceType: "booking",
        resourceId: id,
        metadata: { fromStatus: booking.status, targetStatus: fsmResult.value.status, auditNote },
        at: Date.now(),
      });
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    logger.error("POST /api/v1/admin/bookings/[id]/adjust-status failed", {
      err: err instanceof Error ? err.message : String(err),
    });
    return NextResponse.json(
      { ok: false, error: { code: "INTERNAL_ERROR", message: "Failed to adjust booking status" } },
      { status: 500 },
    );
  }
}
