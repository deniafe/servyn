import "server-only";
import { revalidatePath } from "next/cache";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@servyn/db";
import { createProductRepository, productRecordToDto } from "@servyn/domain-catalog";
import { createLogger } from "@servyn/observability";
import { requireRole } from "@/lib/auth";
import { enforceRateLimit, appErrorResponse } from "@/lib/api-guard";

const logger = createLogger({ service: "web", module: "api.vendor.products.status" });

const StatusInputSchema = z.object({
  status: z.enum(["draft", "active", "paused"]),
});

/** POST /api/v1/vendor/products/[id]/status — publish / pause / draft toggle */
export async function POST(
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
  const parsed = StatusInputSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: "VALIDATION_ERROR",
          message: 'status must be "draft", "active", or "paused"',
        },
      },
      { status: 400 },
    );
  }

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

    const updated = await repo.setProductStatus(id, parsed.data.status);
    if (!updated) {
      return NextResponse.json(
        { ok: false, error: { code: "NOT_FOUND", message: "Product not found." } },
        { status: 404 },
      );
    }

    logger.info("product_status_changed", {
      userId: session.identity.user.id,
      productId: id,
      status: parsed.data.status,
    });
    revalidatePath("/seller/products");
    revalidatePath(`/seller/products/${id}`);

    return NextResponse.json({ ok: true, data: { product: productRecordToDto(updated) } });
  } catch (err) {
    logger.error("product_status_error", {
      userId: session.identity.user.id,
      productId: id,
      error: err instanceof Error ? err.message : String(err),
    });
    return appErrorResponse(err);
  }
}
