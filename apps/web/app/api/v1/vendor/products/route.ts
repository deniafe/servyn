import "server-only";
import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@servyn/db";
import {
  createCatalogRepository,
  createProductRepository,
  productRecordToDto,
} from "@servyn/domain-catalog";
import { createLogger } from "@servyn/observability";
import { CreateProductInputSchema } from "@servyn/shared";
import { requireRole } from "@/lib/auth";
import { enforceRateLimit, appErrorResponse } from "@/lib/api-guard";

const logger = createLogger({ service: "web", module: "api.vendor.products" });

/** GET /api/v1/vendor/products — list the authenticated seller's products */
export async function GET(_req: NextRequest): Promise<NextResponse> {
  const gate = await requireRole("seller", { returnTo: "/seller" });
  if (!gate.allowed) {
    return NextResponse.json(
      { ok: false, error: { code: "FORBIDDEN", message: "Seller role required." } },
      { status: 403 },
    );
  }
  const session = gate.session;
  const rateLimited = await enforceRateLimit("api", session.identity.user.id as string);
  if (rateLimited) return rateLimited;

  try {
    const repo = createProductRepository(getDb());
    const records = await repo.listProductsBySellerId(session.identity.user.id as string);
    const products = records.map(productRecordToDto);

    logger.info("seller_products_fetched", {
      userId: session.identity.user.id,
      count: products.length,
    });

    return NextResponse.json({ ok: true, data: { products } });
  } catch (err) {
    logger.error("seller_products_fetch_error", {
      userId: session.identity.user.id,
      error: err instanceof Error ? err.message : String(err),
    });
    return appErrorResponse(err);
  }
}

/** POST /api/v1/vendor/products — create a new product listing */
export async function POST(req: NextRequest): Promise<NextResponse> {
  const gate = await requireRole("seller", { returnTo: "/seller" });
  if (!gate.allowed) {
    return NextResponse.json(
      { ok: false, error: { code: "FORBIDDEN", message: "Seller role required." } },
      { status: 403 },
    );
  }
  const session = gate.session;
  const rateLimited = await enforceRateLimit("api", session.identity.user.id as string);
  if (rateLimited) return rateLimited;

  const body: unknown = await req.json().catch(() => ({}));
  const parsed = CreateProductInputSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: "VALIDATION_ERROR",
          message: "Invalid product data",
          details: parsed.error.flatten().fieldErrors,
        },
      },
      { status: 400 },
    );
  }

  try {
    const db = getDb();
    const productCategories = await createCatalogRepository(db).listCategories("product");
    const validCategory = productCategories.find(
      (c) => c.id === parsed.data.categoryId && c.active,
    );
    if (!validCategory) {
      return NextResponse.json(
        {
          ok: false,
          error: {
            code: "VALIDATION_ERROR",
            message: "Invalid or inactive product category.",
          },
        },
        { status: 400 },
      );
    }

    const repo = createProductRepository(db);
    const record = await repo.insertProduct({
      ...parsed.data,
      sellerId: session.identity.user.id as string,
    });
    const product = productRecordToDto(record);

    logger.info("product_created", {
      userId: session.identity.user.id,
      productId: product.id,
      title: product.title,
    });

    return NextResponse.json({ ok: true, data: { product } }, { status: 201 });
  } catch (err) {
    logger.error("product_create_error", {
      userId: session.identity.user.id,
      error: err instanceof Error ? err.message : String(err),
    });
    return appErrorResponse(err);
  }
}
