import "server-only";
import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@servyn/db";
import { createCommerceRepository } from "@servyn/domain-commerce";
import { createProductRepository } from "@servyn/domain-catalog";
import { createIdentityRepository } from "@servyn/domain-identity";
import { asUserId } from "@servyn/core";
import { maskCustomerFirstName } from "@servyn/shared";
import { createLogger } from "@servyn/observability";
import { appErrorResponse } from "@/lib/api-guard";
import { getCurrentIdentity } from "@/lib/auth";

const logger = createLogger({ service: "web", module: "api.seller.enquiries" });

/** GET /api/v1/seller/enquiries — list seller's inbound bulk enquiries */
export async function GET(_req: NextRequest): Promise<NextResponse> {
  const session = await getCurrentIdentity();
  if (!session) {
    return NextResponse.json(
      { ok: false, error: { code: "UNAUTHORIZED", message: "Sign in required." } },
      { status: 401 },
    );
  }
  if (!session.identity.roles.includes("seller")) {
    return NextResponse.json(
      { ok: false, error: { code: "FORBIDDEN", message: "Seller access required." } },
      { status: 403 },
    );
  }

  try {
    const db = getDb();
    const commerceRepo = createCommerceRepository(db);
    const productRepo = createProductRepository(db);
    const identityRepo = createIdentityRepository(db);
    const sellerId = asUserId(session.identity.user.id);

    const enquiries = await commerceRepo.findBulkEnquiriesBySellerId(sellerId);

    const enriched = await Promise.all(
      enquiries.map(async (enq) => {
        const [product, customer] = await Promise.all([
          productRepo.findProductById(String(enq.productId)).catch(() => null),
          identityRepo.findUserById(enq.customerId).catch(() => null),
        ]);
        const quoteLines = enq.quoteLines ?? null;
        const quoteTotalMinor = quoteLines
          ? quoteLines.reduce((sum, l) => sum + l.unitPriceMinor * l.quantity, 0)
          : null;
        return {
          id: String(enq.id),
          productId: String(enq.productId),
          productTitle: product?.title ?? "Product",
          productSlug: product?.slug ?? String(enq.productId),
          productImage: product?.images?.[0]?.url ?? null,
          customerId: String(enq.customerId),
          customerDisplayName: maskCustomerFirstName(customer?.email),
          sellerId: String(enq.sellerId),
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
    logger.error("seller_enquiries_get_error", {
      userId: session.identity.user.id,
      error: err instanceof Error ? err.message : String(err),
    });
    return appErrorResponse(err);
  }
}
