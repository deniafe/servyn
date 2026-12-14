import "server-only";
import { NextRequest, NextResponse } from "next/server";
import { newUlid } from "@servyn/core";
import { ProductImageUploadRequestSchema } from "@servyn/shared";
import { createLogger } from "@servyn/observability";
import { requireRole } from "@/lib/auth";
import { enforceRateLimit } from "@/lib/api-guard";
import { generateR2PresignedUrl, getR2PublicCdnOrigin, getR2PublicConfig } from "@/lib/r2-presign";

const logger = createLogger({ service: "web", module: "api.vendor.images.upload-url" });

const CONTENT_TYPE_BY_EXT: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
};

/**
 * POST /api/v1/vendor/images/upload-url
 * Seller-gated presigned PUT for public listing images (products) and
 * storefront banners — R2 public bucket, 15-minute expiry, content type signed
 * into the URL. Degrades honestly when R2 env vars are absent so the URL-entry
 * fallback fields stay usable in dev.
 */
export async function POST(req: NextRequest): Promise<NextResponse> {
  const gate = await requireRole("seller", { returnTo: "/seller/storefront" });
  if (!gate.allowed) {
    return NextResponse.json(
      { ok: false, error: { code: "FORBIDDEN", message: "Seller role required." } },
      { status: 403 },
    );
  }
  const session = gate.session;
  const rateLimited = await enforceRateLimit("uploadPresign", session.identity.user.id);
  if (rateLimited) return rateLimited;

  const body: unknown = await req.json().catch(() => ({}));
  const parsed = ProductImageUploadRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: "VALIDATION_ERROR",
          message: "Unsupported image type.",
          details: parsed.error.flatten().fieldErrors,
        },
      },
      { status: 400 },
    );
  }
  if (CONTENT_TYPE_BY_EXT[parsed.data.fileExt] !== parsed.data.contentType) {
    return NextResponse.json(
      {
        ok: false,
        error: { code: "VALIDATION_ERROR", message: "File extension does not match the content type." },
      },
      { status: 400 },
    );
  }

  const config = getR2PublicConfig();
  const cdnOrigin = getR2PublicCdnOrigin();
  if (!config || !cdnOrigin) {
    logger.info("image_presign_unavailable — public R2 bucket or CDN not configured");
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: "R2_UNAVAILABLE",
          message: "Image upload is not configured — add an HTTPS image URL instead.",
        },
      },
      { status: 503 },
    );
  }

  const prefix = parsed.data.purpose === "product" ? "products" : "storefronts";
  const objectKey = `${prefix}/${session.identity.user.id}/${newUlid().toLowerCase()}.${parsed.data.fileExt}`;
  const uploadUrl = generateR2PresignedUrl(config, {
    method: "PUT",
    objectKey,
    expiresIn: 900,
    contentType: parsed.data.contentType,
  });

  logger.info("image_presign_issued", {
    userId: session.identity.user.id,
    purpose: parsed.data.purpose,
  });
  return NextResponse.json({
    ok: true,
    data: { uploadUrl, publicUrl: `${cdnOrigin}/${objectKey}`, objectKey },
  });
}
