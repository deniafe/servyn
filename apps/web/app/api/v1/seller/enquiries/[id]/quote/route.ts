import "server-only";
import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@servyn/db";
import { createCommerceRepository } from "@servyn/domain-commerce";
import { createProductRepository } from "@servyn/domain-catalog";
import { asBulkEnquiryId } from "@servyn/core";
import { SendQuoteInputSchema } from "@servyn/shared";
import { createLogger } from "@servyn/observability";
import { enforceRateLimit, appErrorResponse } from "@/lib/api-guard";
import { getCurrentIdentity } from "@/lib/auth";
import { inngest } from "@/inngest/client";
import { formatPence } from "@/lib/format-pence";

const logger = createLogger({ service: "web", module: "api.seller.enquiries.quote" });

/** POST /api/v1/seller/enquiries/[id]/quote — send a quote to the customer */
export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const session = await getCurrentIdentity();
  if (!session) {
    return NextResponse.json(
      { ok: false, error: { code: "UNAUTHORIZED", message: "Sign in required." } },
      { status: 401 },
    );
  }
  if (!session.identity.roles.includes("seller")) {
    return NextResponse.json(
      { ok: false, error: { code: "FORBIDDEN", message: "Seller access required." } },
      { status: 403 },
    );
  }

  const rl = await enforceRateLimit("bulkEnquiry", session.identity.user.id);
  if (rl) return rl;

  const { id } = await context.params;
  const body: unknown = await req.json().catch(() => ({}));
  const parsed = SendQuoteInputSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: "VALIDATION_ERROR",
          message: "Please add at least one valid quote line.",
          details: parsed.error.flatten().fieldErrors,
        },
      },
      { status: 400 },
    );
  }

  try {
    const db = getDb();
    const commerceRepo = createCommerceRepository(db);
    const productRepo = createProductRepository(db);

    const enquiry = await commerceRepo.findBulkEnquiryById(asBulkEnquiryId(id));
    if (!enquiry || String(enquiry.sellerId) !== session.identity.user.id) {
      return NextResponse.json(
        { ok: false, error: { code: "NOT_FOUND", message: "Enquiry not found." } },
        { status: 404 },
      );
    }

    if (enquiry.state !== "enquired") {
      return NextResponse.json(
        { ok: false, error: { code: "CONFLICT", message: "Enquiry has already been actioned." } },
        { status: 409 },
      );
    }

    const updated = await commerceRepo.updateBulkEnquiryState(
      enquiry.id,
      "quoted",
      parsed.data.lines,
    );

    const product = await productRepo.findProductById(String(enquiry.productId)).catch(() => null);
    const quoteTotalMinor = parsed.data.lines.reduce(
      (sum, l) => sum + l.unitPriceMinor * l.quantity,
      0,
    );

    try {
      await inngest.send({
        name: "notification/send",
        data: {
          userId: String(enquiry.customerId),
          eventType: "bulk_enquiry_quoted",
          channels: ["email", "in_app"],
          inApp: {
            title: "Bulk quote received",
            body: `You received a quote of ${formatPence(quoteTotalMinor)} for ${product?.title ?? "your enquiry"}.`,
            url: "/account/enquiries",
          },
        },
      });
    } catch (notifyErr) {
      logger.warn("bulk_enquiry_quote_notification_failed", {
        enquiryId: id,
        error: notifyErr instanceof Error ? notifyErr.message : String(notifyErr),
      });
    }

    logger.info("bulk_enquiry_quoted", {
      enquiryId: id,
      sellerId: session.identity.user.id,
      quoteTotalMinor,
    });

    return NextResponse.json({
      ok: true,
      data: {
        enquiry: {
          id: String(updated.id),
          productId: String(updated.productId),
          productTitle: product?.title ?? "Product",
          productSlug: product?.slug ?? String(updated.productId),
          productImage: product?.images?.[0]?.url ?? null,
          customerId: String(updated.customerId),
          sellerId: String(updated.sellerId),
          state: updated.state,
          request: updated.request,
          quoteLines: updated.quoteLines,
          quoteTotalMinor,
          createdAt: updated.createdAt.toISOString(),
          updatedAt: updated.updatedAt.toISOString(),
        },
      },
    });
  } catch (err) {
    logger.error("seller_enquiry_quote_error", {
      userId: session.identity.user.id,
      id,
      error: err instanceof Error ? err.message : String(err),
    });
    return appErrorResponse(err);
  }
}
