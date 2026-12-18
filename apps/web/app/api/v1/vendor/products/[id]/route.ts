import "server-only";
import { revalidatePath } from "next/cache";
import { NextRequest, NextResponse } from "next/server";
import { asUserId } from "@servyn/core";
import { getDb } from "@servyn/db";
import {
  createCatalogRepository,
  createProductRepository,
  productRecordToDto,
} from "@servyn/domain-catalog";
import { createCommerceRepository } from "@servyn/domain-commerce";
import { createNotificationsRepository } from "@servyn/domain-notifications";
import { createLogger } from "@servyn/observability";
import { UpdateProductInputSchema } from "@servyn/shared";
import { requireRole } from "@/lib/auth";
import { enforceRateLimit, appErrorResponse } from "@/lib/api-guard";
import { inngest } from "@/inngest/client";

const logger = createLogger({ service: "web", module: "api.vendor.products.detail" });

/** PATCH /api/v1/vendor/products/[id] — update a product listing */
export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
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

  const { id } = await params;

  const body: unknown = await req.json().catch(() => ({}));
  const parsed = UpdateProductInputSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: "VALIDATION_ERROR",
          message: "Invalid update data",
          details: parsed.error.flatten().fieldErrors,
        },
      },
      { status: 400 },
    );
  }

  try {
    const db = getDb();
    const repo = createProductRepository(db);

    // ownership check
    const existing = await repo.findProductById(id);
    if (!existing || existing.listingStatus === "deleted") {
      return NextResponse.json(
        { ok: false, error: { code: "NOT_FOUND", message: "Product not found." } },
        { status: 404 },
      );
    }
    if (existing.sellerId !== (session.identity.user.id as string)) {
      return NextResponse.json(
        { ok: false, error: { code: "FORBIDDEN", message: "Not your product." } },
        { status: 403 },
      );
    }

    if (parsed.data.categoryId !== undefined) {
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
    }

    const updated = await repo.updateProduct(id, parsed.data);
    if (!updated) {
      return NextResponse.json(
        { ok: false, error: { code: "NOT_FOUND", message: "Product not found after update." } },
        { status: 404 },
      );
    }

    // U24: durable back-in-stock fan-out — fire-and-forget, never blocks the PATCH.
    if (parsed.data.stock !== undefined && parsed.data.stock !== existing.stock) {
      if (existing.stock === 0 && updated.stock > 0) {
        try {
          const commerceRepo = createCommerceRepository(db);
          const notifRepo = createNotificationsRepository(db);
          const alerts = await commerceRepo.listUnnotifiedStockAlerts(id);
          const category = await createCatalogRepository(db).findCategoryById(updated.categoryId);
          const productUrl = `/market/${category?.slug ?? "market"}/${updated.slug}`;
          const inAppAlertIds: string[] = [];
          for (const alert of alerts) {
            if (alert.userId) {
              await notifRepo.insertNotification({
                userId: asUserId(alert.userId),
                channel: "in_app",
                type: "product_back_in_stock",
                payload: {
                  title: "Back in stock",
                  body: `${updated.title} is back in stock.`,
                  url: productUrl,
                },
                readAt: null,
              });
              inAppAlertIds.push(alert.id);
            }
          }
          if (!process.env["INNGEST_EVENT_KEY"] && inAppAlertIds.length > 0) {
            await commerceRepo.markStockAlertsNotified(inAppAlertIds);
          }
        } catch (inAppErr) {
          logger.warn("product_back_in_stock_in_app_failed", {
            productId: id,
            error: inAppErr instanceof Error ? inAppErr.message : String(inAppErr),
          });
        }
      }

      await inngest
        .send({
          name: "product/stock.updated",
          data: { productId: id, prevStock: existing.stock, stock: updated.stock },
        })
        .catch((sendErr: unknown) => {
          logger.warn("product_stock_event_send_failed", {
            productId: id,
            error: sendErr instanceof Error ? sendErr.message : String(sendErr),
          });
        });
    }

    logger.info("product_updated", { userId: session.identity.user.id, productId: id });
    revalidatePath("/seller/products");
    revalidatePath(`/seller/products/${id}`);
    return NextResponse.json({ ok: true, data: { product: productRecordToDto(updated) } });
  } catch (err) {
    logger.error("product_update_error", {
      userId: session.identity.user.id,
      productId: id,
      error: err instanceof Error ? err.message : String(err),
    });
    return appErrorResponse(err);
  }
}

/** DELETE /api/v1/vendor/products/[id] — soft delete */
export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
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

  const { id } = await params;

  try {
    const repo = createProductRepository(getDb());

    const existing = await repo.findProductById(id);
    if (!existing || existing.listingStatus === "deleted") {
      return NextResponse.json(
        { ok: false, error: { code: "NOT_FOUND", message: "Product not found." } },
        { status: 404 },
      );
    }
    if (existing.sellerId !== (session.identity.user.id as string)) {
      return NextResponse.json(
        { ok: false, error: { code: "FORBIDDEN", message: "Not your product." } },
        { status: 403 },
      );
    }

    await repo.setProductStatus(id, "deleted");
    revalidatePath("/seller/products");
    revalidatePath(`/seller/products/${id}`);
    logger.info("product_deleted", { userId: session.identity.user.id, productId: id });
    return NextResponse.json({ ok: true });
  } catch (err) {
    logger.error("product_delete_error", {
      userId: session.identity.user.id,
      productId: id,
      error: err instanceof Error ? err.message : String(err),
    });
    return appErrorResponse(err);
  }
}
