import "server-only";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@servyn/db";
import { createCommerceRepository } from "@servyn/domain-commerce";
import { createLogger } from "@servyn/observability";
import { enforceRateLimit, appErrorResponse } from "@/lib/api-guard";
import { getCurrentIdentity } from "@/lib/auth";

const logger = createLogger({ service: "web", module: "api.cart.items.id" });

const PatchCartItemSchema = z.object({
  qty: z.number().int().positive().max(999),
});

/** PATCH /api/v1/cart/items/[id] — update item quantity */
export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const session = await getCurrentIdentity();
  if (!session) {
    return NextResponse.json(
      { ok: false, error: { code: "UNAUTHORIZED", message: "Sign in to update your basket." } },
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

  const { id } = await context.params;
  const body: unknown = await req.json().catch(() => ({}));
  const parsed = PatchCartItemSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: { code: "VALIDATION_ERROR", message: "Invalid quantity." } },
      { status: 400 },
    );
  }

  try {
    const db = getDb();
    const repo = createCommerceRepository(db);
    const existing = await repo.findCartItemById(id);
    if (!existing || String(existing.userId) !== session.identity.user.id) {
      return NextResponse.json(
        { ok: false, error: { code: "NOT_FOUND", message: "Basket item not found." } },
        { status: 404 },
      );
    }
    const updated = await repo.updateCartItemQty(id, parsed.data.qty);
    return NextResponse.json({
      ok: true,
      data: {
        item: {
          id: updated.id,
          productId: updated.productId,
          qty: updated.qty,
          unitPriceMinor: updated.unitPriceMinor,
          isBulk: updated.isBulk,
          snapshot: updated.snapshot,
          createdAt: updated.createdAt.toISOString(),
          updatedAt: updated.updatedAt.toISOString(),
        },
      },
    });
  } catch (err) {
    logger.error("cart_item_patch_error", {
      userId: session.identity.user.id,
      id,
      error: err instanceof Error ? err.message : String(err),
    });
    return appErrorResponse(err);
  }
}

/** DELETE /api/v1/cart/items/[id] — remove item from server cart */
export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const session = await getCurrentIdentity();
  if (!session) {
    return NextResponse.json(
      { ok: false, error: { code: "UNAUTHORIZED", message: "Sign in to update your basket." } },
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

  const { id } = await context.params;

  try {
    const db = getDb();
    const repo = createCommerceRepository(db);
    const existing = await repo.findCartItemById(id);
    if (!existing || String(existing.userId) !== session.identity.user.id) {
      return NextResponse.json(
        { ok: false, error: { code: "NOT_FOUND", message: "Basket item not found." } },
        { status: 404 },
      );
    }
    await repo.removeCartItem(id);
    return NextResponse.json({ ok: true });
  } catch (err) {
    logger.error("cart_item_delete_error", {
      userId: session.identity.user.id,
      id,
      error: err instanceof Error ? err.message : String(err),
    });
    return appErrorResponse(err);
  }
}
