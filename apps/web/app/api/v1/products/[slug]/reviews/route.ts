import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@servyn/db";
import { createProductRepository } from "@servyn/domain-catalog";
import { createReviewsRepository } from "@servyn/domain-reviews";
import { createIdentityRepository } from "@servyn/domain-identity";
import { asUserId } from "@servyn/core";
import { appErrorResponse, createApiLogger, enforceRateLimit } from "@/lib/api-guard";
import { buildCustomerDisplayName } from "@/lib/review-helpers";
import type { ProductReviewListResponse } from "@servyn/shared";

const logger = createApiLogger("api.products.reviews");

const PAGE_LIMIT = 20;

/**
 * GET /api/v1/products/[slug]/reviews
 * Public, rate-limited. Returns cursor-paginated published reviews for a product.
 */
export async function GET(
  req: NextRequest,
  context: { params: Promise<{ slug: string }> },
): Promise<NextResponse> {
  try {
    const ipHeader = req.headers.get("x-forwarded-for") ?? "anon";
    const limited = await enforceRateLimit("api", ipHeader);
    if (limited) return limited;

    const { slug } = await context.params;
    const afterCursor = req.nextUrl.searchParams.get("after");
    if (afterCursor !== null && Number.isNaN(new Date(afterCursor).getTime())) {
      return NextResponse.json(
        { ok: false, error: { code: "VALIDATION_ERROR", message: "Invalid cursor parameter." } },
        { status: 400 },
      );
    }

    const db = getDb();
    const productRepo = createProductRepository(db);
    const product = await productRepo.findProductBySlug(slug);
    if (!product) {
      return NextResponse.json(
        { ok: false, error: { code: "NOT_FOUND", message: "Product not found." } },
        { status: 404 },
      );
    }

    const reviewsRepo = createReviewsRepository(db);
    const publishedReviews = await reviewsRepo.findPublishedReviewsByProductId(product.id, {
      cursor: afterCursor,
      limit: PAGE_LIMIT + 1,
    });

    const hasMore = publishedReviews.length > PAGE_LIMIT;
    const page = publishedReviews.slice(0, PAGE_LIMIT);

    // Resolve customer display names via batch customerProfiles lookup
    const identityRepo = createIdentityRepository(db);
    const customerIds = [...new Set(page.map((r) => String(r.customerId)))];
    const profiles = await identityRepo
      .findCustomerProfilesByUserIds(customerIds.map(asUserId))
      .catch(() => []);
    const displayNameMap = new Map(profiles.map((p) => [String(p.userId), p.displayName]));

    const items = page.map((review) => ({
      id: String(review.id),
      orderId: review.orderId ? String(review.orderId) : null,
      rating: review.rating,
      body: review.body,
      moderationState: review.moderationState,
      createdAt: review.createdAt.toISOString(),
      customerName: buildCustomerDisplayName(displayNameMap.get(String(review.customerId))),
      vendorReply: review.vendorReply,
      vendorRepliedAt: review.vendorRepliedAt?.toISOString() ?? null,
    }));

    const nextCursor =
      hasMore && page.length > 0 ? page[page.length - 1]!.createdAt.toISOString() : null;

    const response: ProductReviewListResponse = { items, nextCursor };
    logger.info("product reviews fetched", { slug, count: items.length });
    return NextResponse.json({ ok: true, data: response });
  } catch (err) {
    return appErrorResponse(err);
  }
}
