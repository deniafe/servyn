import "server-only";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@servyn/db";
import { createCommerceRepository } from "@servyn/domain-commerce";
import { createProductRepository } from "@servyn/domain-catalog";
import { asUserId, asProductId } from "@servyn/core";
import { CartItemSnapshotSchema } from "@servyn/shared";
import { createLogger } from "@servyn/observability";
import { enforceRateLimit, appErrorResponse } from "@/lib/api-guard";
import { getCurrentIdentity } from "@/lib/auth";

const logger = createLogger({ service: "web", module: "api.cart.items" });

const UpsertCartItemSchema = z.object({
  productId: z.string().min(1),
  qty: z.number().int().positive().max(999),
  isBulk: z.boolean().default(false),
  unitPriceMinor: z.number().int().nonnegative(),
  snapshot: CartItemSnapshotSchema,
});

/** GET /api/v1/cart/items — list server cart items for the signed-in user */
export async function GET(_req: NextRequest): Promise<NextResponse> {
  const session = await getCurrentIdentity();
  if (!session) {
    return NextResponse.json({ ok: true, data: { items: [] } });
  }

  try {
    const db = getDb();
    const repo = createCommerceRepository(db);
    const items = await repo.findCartItemsByUserId(asUserId(session.identity.user.id));
    return NextResponse.json({
      ok: true,
      data: {
        items: items.map((item) => ({
          id: item.id,
          productId: item.productId,
          qty: item.qty,
          unitPriceMinor: item.unitPriceMinor,
          isBulk: item.isBulk,
          snapshot: item.snapshot,
          createdAt: item.createdAt.toISOString(),
          updatedAt: item.updatedAt.toISOString(),
        })),
      },
    });
  } catch (err) {
    logger.error("cart_items_get_error", {
      userId: session.identity.user.id,
      error: err instanceof Error ? err.message : String(err),
    });
    return appErrorResponse(err);
  }
}

/** POST /api/v1/cart/items — upsert (add or update) a cart item */
export async function POST(req: NextRequest): Promise<NextResponse> {
  const session = await getCurrentIdentity();
  if (!session) {
    return NextResponse.json(
      { ok: false, error: { code: "UNAUTHORIZED", message: "Sign in to save your basket." } },
      { status: 401 },
    );
  }
  if (session.impersonatedBy) {
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: "IMPERSONATION_READ_ONLY",
          message: "This action is disabled during read-only impersonation.",
        },
      },
      { status: 403 },
    );
  }

  const rl = await enforceRateLimit("bulkEnquiry", session.identity.user.id);
  if (rl) return rl;

  const body: unknown = await req.json().catch(() => ({}));
  const parsed = UpsertCartItemSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: { code: "VALIDATION_ERROR", message: "Invalid cart item data." } },
      { status: 400 },
    );
  }

  try {
    const db = getDb();
    const repo = createCommerceRepository(db);
    const productRepo = createProductRepository(db);
    const product = await productRepo.findProductById(parsed.data.productId);
    if (!product || product.listingStatus !== "active") {
      return NextResponse.json(
        { ok: false, error: { code: "NOT_FOUND", message: "Product not found." } },
        { status: 404 },
      );
    }

    // Always resolve unit price server-side
    let unitPriceMinor = product.price.amountMinor;
    if (parsed.data.isBulk && product.bulkOptions && product.bulkOptions.length > 0) {
      const eligibleTiers = product.bulkOptions
        .filter((t) => t.minQty <= parsed.data.qty)
        .sort((a, b) => b.minQty - a.minQty);
      if (eligibleTiers[0]) {
        unitPriceMinor = eligibleTiers[0].priceMinor;
      }
    }

    const item = await repo.upsertCartItem(
      asUserId(session.identity.user.id),
      asProductId(parsed.data.productId),
      parsed.data.isBulk,
      {
        qty: parsed.data.qty,
        unitPriceMinor,
        snapshot: {
          ...parsed.data.snapshot,
          title: product.title,
          image: product.images?.[0]?.url ?? parsed.data.snapshot.image ?? null,
          slug: product.slug,
        },
      },
    );
    return NextResponse.json({
      ok: true,
      data: {
        item: {
          id: item.id,
          productId: item.productId,
          qty: item.qty,
          unitPriceMinor: item.unitPriceMinor,
          isBulk: item.isBulk,
          snapshot: item.snapshot,
          createdAt: item.createdAt.toISOString(),
          updatedAt: item.updatedAt.toISOString(),
        },
      },
    });
  } catch (err) {
    logger.error("cart_items_post_error", {
      userId: session.identity.user.id,
      error: err instanceof Error ? err.message : String(err),
    });
    return appErrorResponse(err);
  }
}
