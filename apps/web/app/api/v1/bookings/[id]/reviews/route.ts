import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@servyn/db";
import { asBookingId, asVendorId } from "@servyn/core";
import { createReviewsRepository, createReviewsService } from "@servyn/domain-reviews";
import { createBookingRepository } from "@servyn/domain-booking";
import { SubmitReviewSchema } from "@servyn/shared";
import { requireAuth } from "@/lib/auth";
import { appErrorResponse, createApiLogger, enforceRateLimit } from "@/lib/api-guard";

const logger = createApiLogger("api.bookings.reviews");

/** GET /api/v1/bookings/[id]/reviews — fetch the review for this booking (if any). */
export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  try {
    const session = await requireAuth();
    const { id: bookingId } = await context.params;

    const db = getDb();
    const repo = createReviewsRepository(db);
    const review = await repo.findReviewByBookingId(asBookingId(bookingId));

    if (!review) {
      return NextResponse.json({ ok: false, error: { code: "NOT_FOUND", message: "No review found." } }, { status: 404 });
    }

    // Only the booking's customer may fetch their own review.
    const bookingRepo = createBookingRepository(db);
    const booking = await bookingRepo.findBookingById(asBookingId(bookingId));
    if (!booking || (booking.customerId as string) !== (session.identity.user.id as string)) {
      return NextResponse.json({ ok: false, error: { code: "FORBIDDEN", message: "Access denied." } }, { status: 403 });
    }

    return NextResponse.json({
      ok: true,
      data: {
        id: review.id as string,
        bookingId: review.bookingId as string | null,
        rating: review.rating,
        body: review.body,
        moderationState: review.moderationState,
        createdAt: review.createdAt.toISOString(),
        vendorReply: review.vendorReply,
        vendorRepliedAt: review.vendorRepliedAt?.toISOString() ?? null,
      },
    });
  } catch (err) {
    return appErrorResponse(err);
  }
}

/** POST /api/v1/bookings/[id]/reviews — submit a review. */
export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  try {
    const session = await requireAuth();
    const userId = session.identity.user.id as string;

    const rateLimited = await enforceRateLimit("api", userId);
    if (rateLimited) return rateLimited;

    const { id: bookingId } = await context.params;
    const body: unknown = await req.json().catch(() => null);
    const parsed = SubmitReviewSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { ok: false, error: { code: "VALIDATION_ERROR", message: "Invalid review data." } },
        { status: 400 },
      );
    }

    // Resolve and guard the booking.
    const db = getDb();
    const bookingRepo = createBookingRepository(db);
    const booking = await bookingRepo.findBookingById(asBookingId(bookingId));
    if (!booking) {
      return NextResponse.json(
        { ok: false, error: { code: "NOT_FOUND", message: "Booking not found." } },
        { status: 404 },
      );
    }

    // Ownership guard — only the booking's customer may leave a review.
    if ((booking.customerId as string) !== userId) {
      return NextResponse.json(
        { ok: false, error: { code: "FORBIDDEN", message: "Only the customer for this booking can leave a review." } },
        { status: 403 },
      );
    }

    // Status guard — booking must be completed before a review is accepted.
    if (booking.status !== "completed") {
      return NextResponse.json(
        { ok: false, error: { code: "INVALID_STATE_TRANSITION", message: "Reviews can only be submitted for completed bookings." } },
        { status: 422 },
      );
    }

    const service = createReviewsService(db);
    const review = await service.submitReview({
      bookingId,
      customerId: userId,
      vendorId: booking.vendorId as string,
      rating: parsed.data.rating,
      body: parsed.data.body ?? null,
    });

    logger.info("review submitted", { bookingId, reviewId: review.id as string, userId });
    return NextResponse.json(
      {
        ok: true,
        data: {
          id: review.id as string,
          moderationState: review.moderationState,
        },
      },
      { status: 201 },
    );
  } catch (err) {
    return appErrorResponse(err);
  }
}
