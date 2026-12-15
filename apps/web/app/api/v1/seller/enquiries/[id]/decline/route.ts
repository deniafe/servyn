import "server-only";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@servyn/db";
import { createCommerceRepository } from "@servyn/domain-commerce";
import { createProductRepository } from "@servyn/domain-catalog";
import { asBulkEnquiryId } from "@servyn/core";
import { createLogger } from "@servyn/observability";
import { enforceRateLimit, appErrorResponse } from "@/lib/api-guard";
import { getCurrentIdentity } from "@/lib/auth";
import { inngest } from "@/inngest/client";

const logger = createLogger({ service: "web", module: "api.seller.enquiries.decline" });

const DeclineEnquirySchema = z.object({
  reason: z.string().max(300).optional(),
});

/** POST /api/v1/seller/enquiries/[id]/decline — decline a bulk enquiry */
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
  const parsed = DeclineEnquirySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: { code: "VALIDATION_ERROR", message: "Reason must be under 300 characters." } },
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

    const trimmedReason = parsed.data.reason?.trim();
    const updated = await commerceRepo.updateBulkEnquiryState(
      enquiry.id,
      "declined",
      undefined,
      trimmedReason ? { ...enquiry.request, declineReason: trimmedReason } : undefined,
    );
    const product = await productRepo.findProductById(String(enquiry.productId)).catch(() => null);

    const reasonSuffix = trimmedReason ? ` Reason: ${trimmedReason}` : "";

    try {
      await inngest.send({
        name: "notification/send",
        data: {
          userId: String(enquiry.customerId),
          eventType: "bulk_enquiry_declined",
          channels: ["email", "in_app"],
          inApp: {
            title: "Bulk enquiry declined",
            body: `Your bulk enquiry for ${product?.title ?? "a product"} was declined.${reasonSuffix}`,
            url: "/account/enquiries",
          },
        },
      });
    } catch (notifyErr) {
      logger.warn("bulk_enquiry_decline_notification_failed", {
        enquiryId: id,
        error: notifyErr instanceof Error ? notifyErr.message : String(notifyErr),
      });
    }

    logger.info("bulk_enquiry_declined", {
      enquiryId: id,
      sellerId: session.identity.user.id,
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
          quoteTotalMinor: null,
          createdAt: updated.createdAt.toISOString(),
          updatedAt: updated.updatedAt.toISOString(),
        },
      },
    });
  } catch (err) {
    logger.error("seller_enquiry_decline_error", {
      userId: session.identity.user.id,
      id,
      error: err instanceof Error ? err.message : String(err),
    });
    return appErrorResponse(err);
  }
}
