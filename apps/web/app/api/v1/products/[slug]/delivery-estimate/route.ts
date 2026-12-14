import "server-only";
import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@servyn/db";
import {
  createProductRepository,
  createVendorRepository,
} from "@servyn/domain-catalog";
import { createLogger } from "@servyn/observability";
import { enforceRateLimit, appErrorResponse } from "@/lib/api-guard";
import { resolvePostcode } from "@/lib/geo/postcodes";

const logger = createLogger({ service: "web", module: "api.products.delivery-estimate" });

/**
 * GET /api/v1/products/[slug]/delivery-estimate?postcode=…
 * Resolves the postcode via postcodes.io (24h cached fetch) and returns the
 * seller's dispatch window + delivery note. Nothing about the customer is
 * persisted — the postcode is used for resolution only.
 */
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ slug: string }> },
): Promise<NextResponse> {
  const ip =
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    req.headers.get("x-real-ip") ??
    "unknown";
  const rateLimited = await enforceRateLimit("search", ip);
  if (rateLimited) return rateLimited;

  const { slug } = await params;
  const postcode = req.nextUrl.searchParams.get("postcode") ?? "";

  try {
    const db = getDb();
    const record = await createProductRepository(db).findProductBySlug(slug);
    if (!record || record.listingStatus !== "active") {
      return NextResponse.json(
        { ok: false, error: { code: "NOT_FOUND", message: "Product not found." } },
        { status: 404 },
      );
    }

    const vendorProfile = await createVendorRepository(db).findVendorProfileByUserId(
      record.sellerId,
    );
    const storefront = vendorProfile?.sellerStorefront ?? null;
    const resolved = await resolvePostcode(postcode);

    return NextResponse.json(
      {
        ok: true,
        data: {
          resolvable: resolved !== null,
          dispatchDays: storefront?.dispatchDays ?? null,
          deliveryNote: storefront?.deliveryNote ?? null,
        },
      },
      {
        headers: {
          "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=7200",
        },
      },
    );
  } catch (err) {
    logger.error("delivery_estimate_error", {
      slug,
      error: err instanceof Error ? err.message : String(err),
    });
    return appErrorResponse(err);
  }
}
