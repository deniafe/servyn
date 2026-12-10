import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@servyn/db";
import { asDisputeId, asUserId, asVendorId, AppError } from "@servyn/core";
import { createDisputesService, createDisputesRepository } from "@servyn/domain-disputes";
import { requireAuth } from "@/lib/auth";
import { appErrorResponse, enforceRateLimit } from "@/lib/api-guard";
import { SubmitEvidenceSchema } from "@servyn/shared";

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  try {
    const session = await requireAuth();
    const rateLimitRes = await enforceRateLimit("api", session.identity.user.id as string);
    if (rateLimitRes) return rateLimitRes;

    const { id } = await params;
    const body = await req.json() as unknown;
    const parsed = SubmitEvidenceSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { ok: false, error: { code: "VALIDATION_ERROR", message: parsed.error.issues[0]?.message ?? "Invalid input." } },
        { status: 422 },
      );
    }

    const db = getDb();
    const repo = createDisputesRepository(db);
    const dispute = await repo.findDisputeById(asDisputeId(id));
    if (!dispute) throw new AppError("NOT_FOUND", "Dispute not found.", 404);

    // Auth: opener (customer) or vendor on the booking
    const userId = session.identity.user.id as string;
    const vendorId = session.identity.vendorProfile?.id as string | undefined;
    const isOpener = (dispute.openedBy as string) === userId;
    let isVendorParty = false;
    if (!isOpener && vendorId) {
      const { createBookingRepository } = await import("@servyn/domain-booking");
      const bookingRepo = createBookingRepository(db);
      const booking = await bookingRepo.findBookingById(dispute.bookingId);
      isVendorParty = booking?.vendorId === asVendorId(vendorId);
    }
    if (!isOpener && !isVendorParty) throw new AppError("FORBIDDEN", "Not authorised.", 403);

    const svc = createDisputesService(db);
    const ev = await svc.submitEvidence({
      disputeId: asDisputeId(id),
      submittedBy: asUserId(userId),
      kind: parsed.data.kind,
      body: parsed.data.body,
      objectKey: parsed.data.objectKey,
    });

    return NextResponse.json({
      ok: true,
      data: {
        id: ev.id as string,
        kind: ev.kind,
        body: ev.body,
        objectKey: ev.objectKey,
        createdAt: ev.createdAt.toISOString(),
      },
    });
  } catch (err) {
    return appErrorResponse(err);
  }
}
