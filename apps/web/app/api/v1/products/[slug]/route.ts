import "server-only";
import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@servyn/db";
import {
  createCatalogRepository,
  createProductRepository,
  createVendorRepository,
} from "@servyn/domain-catalog";
import type { ProductDetailDto } from "@servyn/shared";
import { productRecordToDto } from "@servyn/domain-catalog";
import { createLogger } from "@servyn/observability";
import { enforceRateLimit, appErrorResponse } from "@/lib/api-guard";

const logger = createLogger({ service: "web", module: "api.products.detail" });

/** GET /api/v1/products/[slug] — public product detail for one active product */
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ slug: string }> },
): Promise<NextResponse> {
  const ip =
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    req.headers.get("x-real-ip") ??
    "unknown";
  const rateLimited = await enforceRateLimit("api", ip);
  if (rateLimited) return rateLimited;

  const { slug } = await params;

  try {
    const db = getDb();
    const productRepo = createProductRepository(db);
    const record = await productRepo.findProductBySlug(slug);
    if (!record || record.listingStatus !== "active") {
      return NextResponse.json(
        { ok: false, error: { code: "NOT_FOUND", message: "Product not found." } },
        { status: 404 },
      );
    }

    const [category, vendorProfile] = await Promise.all([
      createCatalogRepository(db).findCategoryById(record.categoryId),
      createVendorRepository(db).findVendorProfileByUserId(record.sellerId),
    ]);

    const detail: ProductDetailDto = {
      ...productRecordToDto(record),
      categorySlug: category?.slug ?? "",
      categoryName: category?.name ?? "",
      seller:
        vendorProfile && vendorProfile.isSeller
          ? {
              userId: vendorProfile.userId,
              slug: vendorProfile.slug,
              storefrontName: vendorProfile.businessName,
            }
          : null,
    };

    return NextResponse.json(
      { ok: true, data: { product: detail } },
      {
        headers: {
          "Cache-Control": "public, s-maxage=60, stale-while-revalidate=300",
        },
      },
    );
  } catch (err) {
    logger.error("public_product_detail_error", {
      slug,
      error: err instanceof Error ? err.message : String(err),
    });
    return appErrorResponse(err);
  }
}
