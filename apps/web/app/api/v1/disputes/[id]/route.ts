import { NextResponse } from "next/server";
import { getDb } from "@servyn/db";
import { asDisputeId, asVendorId } from "@servyn/core";
import { createDisputesRepository } from "@servyn/domain-disputes";
import { requireAuth } from "@/lib/auth";
import { appErrorResponse } from "@/lib/api-guard";
import { AppError } from "@servyn/core";

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  try {
    const session = await requireAuth();
    const { id } = await params;
    const db = getDb();
    const repo = createDisputesRepository(db);
    const dispute = await repo.findDisputeById(asDisputeId(id));
    if (!dispute) throw new AppError("NOT_FOUND", "Dispute not found.", 404);

    // Authorise: customer who opened it, or vendor whose booking it is
    const userId = session.identity.user.id as string;
    const vendorId = session.identity.vendorProfile?.id as string | undefined;
    const isOpener = (dispute.openedBy as string) === userId;

    // For vendor check, resolve via booking
    let isVendorParty = false;
    if (!isOpener && vendorId) {
      // Simple vendor check: load booking to verify vendor ownership
      const { createBookingRepository } = await import("@servyn/domain-booking");
      const bookingRepo = createBookingRepository(db);
      const booking = await bookingRepo.findBookingById(dispute.bookingId);
      isVendorParty = booking?.vendorId === asVendorId(vendorId);
    }

    if (!isOpener && !isVendorParty) {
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
