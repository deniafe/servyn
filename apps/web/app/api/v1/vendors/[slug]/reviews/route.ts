import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@servyn/db";
import { asVendorId } from "@servyn/core";
import { createReviewsRepository } from "@servyn/domain-reviews";
import { createVendorRepository } from "@servyn/domain-catalog";
import { appErrorResponse, createApiLogger } from "@/lib/api-guard";

const logger = createApiLogger("api.vendors.reviews");

/** GET /api/v1/vendors/[slug]/reviews — public paginated published reviews for a vendor. */
export async function GET(
  req: NextRequest,
  context: { params: Promise<{ slug: string }> },
): Promise<NextResponse> {
  try {
    const { slug } = await context.params;
    const db = getDb();

    const vendorRepo = createVendorRepository(db);
    const vendor = await vendorRepo.findVendorProfileBySlug(slug);
    if (!vendor) {
      return NextResponse.json(
        { ok: false, error: { code: "NOT_FOUND", message: "Vendor not found." } },
        { status: 404 },
      );
    }

    const reviewsRepo = createReviewsRepository(db);
    const reviews = await reviewsRepo.findPublishedReviewsByVendorId(asVendorId(vendor.id as string));

    const items = reviews.map((r) => ({
      id: r.id as string,
      bookingId: r.bookingId as string | null,
      rating: r.rating,
      body: r.body,
      moderationState: r.moderationState,
      createdAt: r.createdAt.toISOString(),
      customerName: "Customer", // anonymised for public view — real name shown only in vendor dashboard
      vendorReply: r.vendorReply,
      vendorRepliedAt: r.vendorRepliedAt?.toISOString() ?? null,
    }));

    return NextResponse.json({ ok: true, data: { items, nextCursor: null } });
  } catch (err) {
    logger.warn("vendor reviews fetch failed", { err: String(err) });
    return appErrorResponse(err);
  }
}
