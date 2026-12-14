import "server-only";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@servyn/db";
import { createProductRepository, createVendorRepository } from "@servyn/domain-catalog";
import { createCommerceRepository } from "@servyn/domain-commerce";
import { createIdentityRepository } from "@servyn/domain-identity";
import { BulkEnquirySubmitSchema } from "@servyn/shared";
import { createLogger, getClientIp, verifyTurnstileToken } from "@servyn/observability";
import { enforceRateLimit, appErrorResponse } from "@/lib/api-guard";
import { getCurrentIdentity } from "@/lib/auth";
import { inngest } from "@/inngest/client";
import { buildBulkEnquirySellerEmail } from "@/lib/market-emails";

const BulkEnquiryRequestSchema = BulkEnquirySubmitSchema.extend({
  turnstileToken: z.string().optional(),
});

const logger = createLogger({ service: "web", module: "api.products.bulk-enquiry" });

/**
 * POST /api/v1/products/[slug]/bulk-enquiry
 * Authenticated bulk-enquiry submission → bulk_enquiries row in state
 * `enquired`, plus a seller notification through the centralised
 * fan-out. Quote builder / history / convert-to-order are U25 scope.
 * The route resolves the product by slug or id so both URL shapes work.
 */
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ slug: string }> },
): Promise<NextResponse> {
  const session = await getCurrentIdentity();
  if (!session) {
    return NextResponse.json(
      { ok: false, error: { code: "UNAUTHORIZED", message: "Sign in to enquire about bulk pricing." } },
      { status: 401 },
    );
  }
  const rateLimited = await enforceRateLimit("bulkEnquiry", session.identity.user.id);
  if (rateLimited) return rateLimited;

  const { slug } = await params;

  const body: unknown = await req.json().catch(() => ({}));
  const parsed = BulkEnquiryRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: "VALIDATION_ERROR",
          message: "Check the quantity and your message.",
          details: parsed.error.flatten().fieldErrors,
        },
      },
      { status: 400 },
    );
  }

  const turnstile = await verifyTurnstileToken(parsed.data.turnstileToken, getClientIp(req));
  if (!turnstile.success) {
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: "BOT_CHECK_FAILED",
          message: "Security check failed. Please try again.",
        },
      },
      { status: 400 },
    );
  }

  try {
    const db = getDb();
    const productRepo = createProductRepository(db);
    const record =
      (await productRepo.findProductBySlug(slug)) ?? (await productRepo.findProductById(slug));
    if (!record || record.listingStatus !== "active") {
      return NextResponse.json(
        { ok: false, error: { code: "NOT_FOUND", message: "Product not found." } },
        { status: 404 },
      );
    }

    const commerceRepo = createCommerceRepository(db);
    const enquiry = await commerceRepo.insertBulkEnquiry({
      customerId: session.identity.user.id,
      sellerId: record.sellerId,
      productId: record.id,
      state: "enquired",
      request: {
        quantity: parsed.data.qty,
        notes: parsed.data.message,
        contactNote: parsed.data.contactNote,
      },
    });

    // Seller notification through the U19 fan-out (email + in-app).
    const [sellerUser, vendorProfile] = await Promise.all([
      createIdentityRepository(db).findUserById(record.sellerId),
      createVendorRepository(db).findVendorProfileByUserId(record.sellerId),
    ]);
    if (sellerUser?.email) {
      const emailContent = buildBulkEnquirySellerEmail({
        sellerName: vendorProfile?.businessName ?? "there",
        productName: record.title,
        qty: parsed.data.qty,
        message: parsed.data.message,
        contactNote: parsed.data.contactNote,
      });
      await inngest.send({
        name: "notification/send",
        data: {
          userId: record.sellerId,
          eventType: "bulk_enquiry_received",
          channels: ["email", "in_app"],
          email: {
            to: sellerUser.email,
            subject: emailContent.subject,
            text: emailContent.text,
          },
          inApp: {
            title: "New bulk enquiry",
            body: `${parsed.data.qty} × ${record.title} — reply from your seller dashboard.`,
            url: "/seller",
          },
        },
      });
    }

    logger.info("bulk_enquiry_created", {
      enquiryId: enquiry.id,
      productId: record.id,
      qty: parsed.data.qty,
    });
    return NextResponse.json({ ok: true, data: { enquiryId: enquiry.id } }, { status: 201 });
  } catch (err) {
    logger.error("bulk_enquiry_error", {
      slug,
      error: err instanceof Error ? err.message : String(err),
    });
    return appErrorResponse(err);
  }
}
