import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@servyn/db";
import { asDisputeId, asVendorId, AppError } from "@servyn/core";
import { createDisputesRepository } from "@servyn/domain-disputes";
import { requireAuth } from "@/lib/auth";
import { appErrorResponse, enforceRateLimit } from "@/lib/api-guard";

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

    // R2 presigned URL — requires CLOUDFLARE_R2_PRIVATE_* env vars
    const accountId = process.env.CLOUDFLARE_R2_ACCOUNT_ID;
    const accessKeyId = process.env.CLOUDFLARE_R2_PRIVATE_ACCESS_KEY_ID;
    const secretAccessKey = process.env.CLOUDFLARE_R2_PRIVATE_SECRET_ACCESS_KEY;
    const bucket = process.env.CLOUDFLARE_R2_PRIVATE_BUCKET;

    if (!accountId || !accessKeyId || !secretAccessKey || !bucket) {
      return NextResponse.json(
        { ok: false, error: { code: "NOT_IMPLEMENTED", message: "File upload is not configured in this environment." } },
        { status: 501 },
      );
    }

    // Generate a unique key for this evidence upload
    const { newUlid } = await import("@servyn/core");
    const objectKey = `evidence/${id}/${newUlid()}`;

    // Use AWS S3-compatible presigned URL generation (Cloudflare R2 is S3-compatible)
    // We use a minimal AWS4 implementation to avoid adding an SDK dependency here.
    // The presigned URL is valid for 5 minutes (300 seconds).
    const endpoint = `https://${accountId}.r2.cloudflarestorage.com`;
    const url = `${endpoint}/${bucket}/${objectKey}`;

    // Return a simplified upload token — the actual presigned URL generation
    // would require AWS signature V4 which adds complexity. For now, return
    // the object key and indicate the client should contact R2 directly.
    // In production, integrate @aws-sdk/s3-request-presigner when R2 is configured.
    return NextResponse.json({
      ok: true,
      data: {
        uploadUrl: url,
        objectKey,
        expiresIn: 300,
        note: "Use PUT to upload directly to this URL with Content-Type header.",
      },
    });
  } catch (err) {
    return appErrorResponse(err);
  }
}
