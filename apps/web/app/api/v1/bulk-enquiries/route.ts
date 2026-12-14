import "server-only";
import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@servyn/db";
import { createCommerceRepository } from "@servyn/domain-commerce";
import { createProductRepository } from "@servyn/domain-catalog";
import { asUserId } from "@servyn/core";
import { createLogger } from "@servyn/observability";
import { appErrorResponse } from "@/lib/api-guard";
import { requireAuth } from "@/lib/auth";

const logger = createLogger({ service: "web", module: "api.bulk-enquiries" });

/** GET /api/v1/bulk-enquiries — list customer's bulk enquiries */
export async function GET(_req: NextRequest): Promise<NextResponse> {
  const session = await requireAuth();

  try {
    const db = getDb();
    const repo = createCommerceRepository(db);
    const productRepo = createProductRepository(db);
    const userId = asUserId(session.identity.user.id);
    const enquiries = await repo.findBulkEnquiriesByCustomerId(userId);

    const enriched = await Promise.all(
      enquiries.map(async (enq) => {
        const product = await productRepo.findProductById(String(enq.productId)).catch(() => null);
        const quoteLines = enq.quoteLines ?? null;
        const quoteTotalMinor = quoteLines
          ? quoteLines.reduce((sum, l) => sum + l.unitPriceMinor * l.quantity, 0)
          : null;
        return {
          id: enq.id,
          productId: enq.productId,
          productTitle: product?.title ?? "Product",
          productSlug: product?.slug ?? String(enq.productId),
          productImage: product?.images?.[0]?.url ?? null,
          customerId: enq.customerId,
          sellerId: enq.sellerId,
          state: enq.state,
          request: enq.request,
          quoteLines,
          quoteTotalMinor,
          createdAt: enq.createdAt.toISOString(),
          updatedAt: enq.updatedAt.toISOString(),
        };
      }),
    );

    return NextResponse.json({ ok: true, data: { enquiries: enriched } });
  } catch (err) {
    logger.error("bulk_enquiries_get_error", {
      userId: session.identity.user.id,
      error: err instanceof Error ? err.message : String(err),
    });
    return appErrorResponse(err);
  }
}
