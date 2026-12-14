import "server-only";
import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@servyn/db";
import { createCatalogRepository, createVendorRepository } from "@servyn/domain-catalog";
import { createLogger } from "@servyn/observability";
import { enforceRateLimit, appErrorResponse } from "@/lib/api-guard";
import { toStorefrontDto } from "@/lib/storefront-dto";

const logger = createLogger({ service: "web", module: "api.sellers.detail" });

/** GET /api/v1/sellers/[slug] — public seller storefront payload */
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
    const bundle = await createVendorRepository(db).findSellerStorefrontBySlug(slug);
    if (!bundle) {
      return NextResponse.json(
        { ok: false, error: { code: "NOT_FOUND", message: "Seller storefront not found." } },
        { status: 404 },
      );
    }
    const categories = await createCatalogRepository(db).listCategories("product");
    const categorySlugById = new Map(categories.map((c) => [c.id, c.slug]));
    const storefront = toStorefrontDto(bundle, categorySlugById);

    return NextResponse.json(
      { ok: true, data: { storefront } },
      {
        headers: {
          "Cache-Control": "public, s-maxage=60, stale-while-revalidate=300",
        },
      },
    );
  } catch (err) {
    logger.error("public_storefront_error", {
      slug,
      error: err instanceof Error ? err.message : String(err),
    });
    return appErrorResponse(err);
  }
}
