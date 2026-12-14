import "server-only";
import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@servyn/db";
import { createCatalogRepository, createProductRepository, productRecordToDto } from "@servyn/domain-catalog";
import { createLogger } from "@servyn/observability";
import { enforceRateLimit } from "@/lib/api-guard";

const logger = createLogger({ service: "web", module: "api.products" });

/** GET /api/v1/products — public paginated product listing */
export async function GET(req: NextRequest): Promise<NextResponse> {
  const ip =
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    req.headers.get("x-real-ip") ??
    "unknown";
  const rateLimited = await enforceRateLimit("api", ip);
  if (rateLimited) return rateLimited;

  const params = req.nextUrl.searchParams;
  const categorySlug = params.get("category") ?? undefined;
  const q = params.get("q") ?? undefined;
  const limitParam = params.get("limit");
  const offsetParam = params.get("offset");

  const limit = limitParam ? Math.min(50, Math.max(1, parseInt(limitParam, 10))) : 20;
  const offset = offsetParam ? Math.max(0, parseInt(offsetParam, 10)) : 0;

  if (Number.isNaN(limit) || Number.isNaN(offset)) {
    return NextResponse.json(
      { ok: false, error: { code: "VALIDATION_ERROR", message: "Invalid pagination params." } },
      { status: 400 },
    );
  }

  try {
    const db = getDb();
    let categoryId: string | undefined;

    if (categorySlug) {
      const catalogRepo = createCatalogRepository(db);
      const category = await catalogRepo.findCategoryBySlug(categorySlug);
      if (!category || category.kind !== "product" || !category.active) {
        return NextResponse.json(
          { ok: true, data: { products: [], total: 0 } },
          {
            headers: {
              "Cache-Control": "public, s-maxage=60, stale-while-revalidate=120",
            },
          },
        );
      }
      categoryId = category.id;
    }

    const productRepo = createProductRepository(db);
    const result = await productRepo.listActiveProducts({
      categoryId,
      q,
      limit,
      offset,
    });

    const products = result.products.map(productRecordToDto);

    logger.info("public_products_fetched", { count: products.length, categorySlug, q });

    return NextResponse.json(
      { ok: true, data: { products, total: result.total } },
      {
        headers: {
          "Cache-Control": "public, s-maxage=60, stale-while-revalidate=120",
        },
      },
    );
  } catch (err) {
    logger.error("public_products_error", {
      error: err instanceof Error ? err.message : String(err),
    });
    return NextResponse.json(
      { ok: false, error: { code: "INTERNAL_ERROR", message: "Failed to fetch products." } },
      { status: 500 },
    );
  }
}
