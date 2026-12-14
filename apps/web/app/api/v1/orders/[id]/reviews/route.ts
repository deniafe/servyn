import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@servyn/db";
import { asOrderId } from "@servyn/core";
import { createReviewsRepository, createReviewsService } from "@servyn/domain-reviews";
import { createCommerceRepository } from "@servyn/domain-commerce";
import { createVendorRepository } from "@servyn/domain-catalog";
import { SubmitOrderReviewSchema } from "@servyn/shared";
import { requireAuth } from "@/lib/auth";
import { appErrorResponse, createApiLogger, enforceRateLimit } from "@/lib/api-guard";

const logger = createApiLogger("api.orders.reviews");

/**
 * GET /api/v1/orders/[id]/reviews
 * Auth-gated. Fetch the existing review for this order (if any).
 */
export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  try {
    const session = await requireAuth();
    const { id: orderId } = await context.params;

    const db = getDb();
    const commerceRepo = createCommerceRepository(db);
    const order = await commerceRepo.findOrderById(asOrderId(orderId));

    if (!order || String(order.customerId) !== session.identity.user.id) {
      return NextResponse.json(
        { ok: false, error: { code: "NOT_FOUND", message: "Order not found." } },
        { status: 404 },
      );
    }

    const reviewsRepo = createReviewsRepository(db);
    const review = await reviewsRepo.findReviewByOrderId(asOrderId(orderId));

    if (!review) {
      return NextResponse.json(
        { ok: false, error: { code: "NOT_FOUND", message: "No review found for this order." } },
        { status: 404 },
      );
    }

    return NextResponse.json({
      ok: true,
      data: {
        id: String(review.id),
        orderId: review.orderId ? String(review.orderId) : null,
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

/**
 * POST /api/v1/orders/[id]/reviews
 * Auth-gated, rate-limited. Submit a review for a delivered order.
 */
export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  try {
    const session = await requireAuth();
    const userId = session.identity.user.id as string;

    const rateLimited = await enforceRateLimit("api", userId);
    if (rateLimited) return rateLimited;

    const { id: orderId } = await context.params;
    const body: unknown = await req.json().catch(() => null);

    const parsed = SubmitOrderReviewSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { ok: false, error: { code: "VALIDATION_ERROR", message: "Invalid review data." } },
        { status: 400 },
      );
    }
    if (parsed.data.orderId !== orderId) {
      return NextResponse.json(
        { ok: false, error: { code: "VALIDATION_ERROR", message: "Order ID mismatch." } },
        { status: 400 },
      );
    }

    const db = getDb();
    const commerceRepo = createCommerceRepository(db);
    const order = await commerceRepo.findOrderById(asOrderId(orderId));

    if (!order) {
      return NextResponse.json(
        { ok: false, error: { code: "NOT_FOUND", message: "Order not found." } },
        { status: 404 },
      );
    }

    // Ownership guard
    if (String(order.customerId) !== userId) {
      return NextResponse.json(
        {
          ok: false,
          error: {
            code: "FORBIDDEN",
            message: "Only the customer for this order can leave a review.",
          },
        },
        { status: 403 },
      );
    }

    // Status guard — must be delivered
    if (order.status !== "delivered") {
      return NextResponse.json(
        {
          ok: false,
          error: {
            code: "FORBIDDEN",
            message: "Reviews can only be submitted for delivered orders.",
          },
        },
        { status: 403 },
      );
    }

    // Resolve the seller's vendor_profile id for rating aggregation
    const vendorRepo = createVendorRepository(db);
    const vendorProfile = await vendorRepo
      .findVendorProfileByUserId(order.sellerId)
      .catch(() => null);
    if (!vendorProfile) {
      return NextResponse.json(
        { ok: false, error: { code: "NOT_FOUND", message: "Seller profile not found." } },
        { status: 404 },
      );
    }

    const service = createReviewsService(db);
    const review = await service.submitOrderReview({
      orderId,
      customerId: userId,
      vendorId: String(vendorProfile.id),
      rating: parsed.data.rating,
      body: parsed.data.body ?? null,
    });

    logger.info("order review submitted", { orderId, reviewId: String(review.id), userId });
    return NextResponse.json(
      { ok: true, data: { reviewId: String(review.id), moderationState: review.moderationState } },
      { status: 201 },
    );
  } catch (err) {
    return appErrorResponse(err);
  }
}
