import { NextResponse } from "next/server";
import { getDb } from "@servyn/db";
import { asDisputeId, asVendorId, AppError } from "@servyn/core";
import { createDisputesRepository } from "@servyn/domain-disputes";
import { createBookingRepository } from "@servyn/domain-booking";
import { requireRole } from "@/lib/auth";
import { appErrorResponse } from "@/lib/api-guard";

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  try {
    const gate = await requireRole("vendor", { requireMfa: true });
    if (!gate.allowed)
      return NextResponse.json(
        { ok: false, error: { code: "FORBIDDEN", message: "Vendor role required." } },
        { status: 403 },
      );

    const { id } = await params;
    const vendorId = gate.session.identity.vendorProfile?.id as string;
    const db = getDb();
    const repo = createDisputesRepository(db);
    const dispute = await repo.findDisputeById(asDisputeId(id));
    if (!dispute) throw new AppError("NOT_FOUND", "Dispute not found.", 404);

    // Authorise: vendor must own the booking
    const bookingRepo = createBookingRepository(db);
    const booking = await bookingRepo.findBookingById(dispute.bookingId);
    if (!booking || booking.vendorId !== asVendorId(vendorId)) {
      throw new AppError("FORBIDDEN", "Not authorised to view this dispute.", 403);
    }

    const evidenceList = await repo.findEvidenceByDisputeId(dispute.id);

    return NextResponse.json({
      ok: true,
      data: {
        id: dispute.id as string,
        bookingId: dispute.bookingId as string,
        reason: dispute.reason,
        description: dispute.description,
        state: dispute.state,
        openedAt: dispute.openedAt.toISOString(),
        resolvedAt: dispute.resolvedAt?.toISOString() ?? null,
        reasonCode: dispute.reasonCode,
        adminNote: dispute.adminNote,
        refundMinor: dispute.refundMinor,
        transferMinor: dispute.transferMinor,
        evidence: evidenceList.map((e) => ({
          id: e.id as string,
          kind: e.kind,
          body: e.body,
          objectKey: e.objectKey,
          submittedBy: e.submittedBy as string,
          createdAt: e.createdAt.toISOString(),
        })),
      },
    });
  } catch (err) {
    return appErrorResponse(err);
  }
}
