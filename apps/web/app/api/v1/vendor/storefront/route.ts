import "server-only";
import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@servyn/db";
import { createCatalogRepository, createVendorRepository } from "@servyn/domain-catalog";
import { StorefrontUpdateInputSchema } from "@servyn/shared";
import { createLogger } from "@servyn/observability";
import { requireRole } from "@/lib/auth";
import { enforceRateLimit, appErrorResponse } from "@/lib/api-guard";
import { toStorefrontDto } from "@/lib/storefront-dto";

const logger = createLogger({ service: "web", module: "api.vendor.storefront" });

/** PATCH /api/v1/vendor/storefront — update the authenticated seller's storefront */
export async function PATCH(req: NextRequest): Promise<NextResponse> {
  const gate = await requireRole("seller", { returnTo: "/seller/storefront" });
  if (!gate.allowed) {
    return NextResponse.json(
      { ok: false, error: { code: "FORBIDDEN", message: "Seller role required." } },
      { status: 403 },
    );
  }
  const session = gate.session;
  const rateLimited = await enforceRateLimit("storefrontUpdate", session.identity.user.id);
  if (rateLimited) return rateLimited;

  const body: unknown = await req.json().catch(() => ({}));
  const parsed = StorefrontUpdateInputSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: "VALIDATION_ERROR",
          message: "Invalid storefront data.",
          details: parsed.error.flatten().fieldErrors,
        },
      },
      { status: 400 },
    );
  }

  try {
    const db = getDb();
    const vendorRepo = createVendorRepository(db);
    const existing = await vendorRepo.findVendorProfileByUserId(session.identity.user.id);
    if (!existing || !existing.isSeller) {
      return NextResponse.json(
        { ok: false, error: { code: "NOT_FOUND", message: "Seller storefront not found." } },
        { status: 404 },
      );
    }

    const updated = await vendorRepo.updateSellerStorefront(existing.id, parsed.data);
    if (!updated) {
      return NextResponse.json(
        { ok: false, error: { code: "NOT_FOUND", message: "Seller storefront not found." } },
        { status: 404 },
      );
    }

    const [bundle, categories] = await Promise.all([
      vendorRepo.findSellerStorefrontByUserId(updated.userId),
      createCatalogRepository(db).listCategories("product"),
    ]);
    if (!bundle) {
      return NextResponse.json(
        { ok: false, error: { code: "NOT_FOUND", message: "Seller storefront not found." } },
        { status: 404 },
      );
    }
    const categorySlugById = new Map(categories.map((c) => [c.id, c.slug]));

    logger.info("storefront_updated", { userId: session.identity.user.id });
    return NextResponse.json({
      ok: true,
      data: { storefront: toStorefrontDto(bundle, categorySlugById) },
    });
  } catch (err) {
    logger.error("storefront_update_error", {
      userId: session.identity.user.id,
      error: err instanceof Error ? err.message : String(err),
    });
    return appErrorResponse(err);
  }
}
