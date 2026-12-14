import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@servyn/db";
import { asDisputeId, asVendorId, AppError, newUlid } from "@servyn/core";
import { createDisputesRepository } from "@servyn/domain-disputes";
import { createBookingRepository } from "@servyn/domain-booking";
import { requireAuth } from "@/lib/auth";
import { appErrorResponse, enforceRateLimit } from "@/lib/api-guard";
import { generateR2PresignedUrl, getR2Config } from "@/lib/r2-presign";

export async function POST(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  try {
    const session = await requireAuth();
    const rateLimitRes = await enforceRateLimit("api", session.identity.user.id as string);
    if (rateLimitRes) return rateLimitRes;

    const { id } = await params;
    const db = getDb();
    const repo = createDisputesRepository(db);
    const dispute = await repo.findDisputeById(asDisputeId(id));
    if (!dispute) throw new AppError("NOT_FOUND", "Dispute not found.", 404);

    // Authorise: opener (customer) or vendor on the booking
    const userId = session.identity.user.id as string;
    const vendorId = session.identity.vendorProfile?.id as string | undefined;
    const isOpener = (dispute.openedBy as string) === userId;
    let isVendorParty = false;
    if (!isOpener && vendorId) {
      const bookingRepo = createBookingRepository(db);
      const booking = await bookingRepo.findBookingById(dispute.bookingId);
      isVendorParty = booking?.vendorId === asVendorId(vendorId);
    }
    if (!isOpener && !isVendorParty) throw new AppError("FORBIDDEN", "Not authorised.", 403);

    // R2 config — 501 when unconfigured so text evidence flow is unaffected
    const r2Config = getR2Config();
    if (!r2Config) {
      return NextResponse.json(
        {
          ok: false,
          error: {
            code: "NOT_IMPLEMENTED",
            message: "File upload is not configured in this environment.",
          },
        },
        { status: 501 },
      );
    }

    const objectKey = `evidence/${id}/${newUlid()}`;

    const uploadUrl = generateR2PresignedUrl(r2Config, {
      method: "PUT",
      objectKey,
      expiresIn: 300, // 5 minutes
      contentType: "application/octet-stream",
    });

    return NextResponse.json({
      ok: true,
      data: {
        uploadUrl,
        objectKey,
        expiresIn: 300,
      },
    });
  } catch (err) {
    return appErrorResponse(err);
  }
}
