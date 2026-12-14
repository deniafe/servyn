import "server-only";
import { NextRequest, NextResponse } from "next/server";
import { getDb, withTransaction } from "@servyn/db";
import { createCommerceRepository } from "@servyn/domain-commerce";
import { createAddressRepository } from "@servyn/domain-identity";
import { asBulkEnquiryId, asUserId, money } from "@servyn/core";
import { createLogger } from "@servyn/observability";
import { enforceRateLimit, appErrorResponse } from "@/lib/api-guard";
import { getCurrentIdentity } from "@/lib/auth";

const logger = createLogger({ service: "web", module: "api.bulk-enquiries.convert" });

/**
 * POST /api/v1/bulk-enquiries/[id]/convert
 * Converts a quoted bulk enquiry into a pending order and marks enquiry state → converted.
 * Customer then completes address/delivery/payment on `/checkout?orderId={id}`.
 */
export async function POST(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const session = await getCurrentIdentity();
  if (!session) {
    return NextResponse.json(
      { ok: false, error: { code: "UNAUTHORIZED", message: "Sign in required." } },
      { status: 401 },
    );
  }

  const rl = await enforceRateLimit("bulkEnquiry", session.identity.user.id);
  if (rl) return rl;

  const { id } = await context.params;

  try {
    const db = getDb();
    const commerceRepo = createCommerceRepository(db);
    const addrRepo = createAddressRepository(db);
    const userId = asUserId(session.identity.user.id);

    const enquiry = await commerceRepo.findBulkEnquiryById(asBulkEnquiryId(id));
    if (!enquiry || String(enquiry.customerId) !== session.identity.user.id) {
      return NextResponse.json(
        { ok: false, error: { code: "NOT_FOUND", message: "Bulk enquiry not found." } },
        { status: 404 },
      );
    }

    if (enquiry.state !== "quoted" || !enquiry.quoteLines || enquiry.quoteLines.length === 0) {
      return NextResponse.json(
        {
          ok: false,
          error: {
            code: "CONFLICT",
            message: "Only quoted enquiries can be converted to an order.",
          },
        },
        { status: 409 },
      );
    }

    const quoteLines = enquiry.quoteLines;
    const quoteSubtotalMinor = quoteLines.reduce(
      (sum, line) => sum + line.unitPriceMinor * line.quantity,
      0,
    );

    const savedAddresses = await addrRepo.findAddressesByUserId(userId);
    const defaultAddress = savedAddresses.find((a) => a.isDefault) ?? savedAddresses[0];

    let orderId = "";
    await withTransaction(async (tx) => {
      const txCommerce = createCommerceRepository(tx);

      const order = await txCommerce.insertOrder({
        customerId: userId,
        sellerId: enquiry.sellerId,
        status: "pending",
        total: money(quoteSubtotalMinor),
        delivery: {
          fullName: defaultAddress?.fullName ?? session.identity.user.email,
          addressLine1: defaultAddress?.line1 ?? "Pending checkout confirmation",
          addressLine2: defaultAddress?.line2,
          city: defaultAddress?.city ?? "Manchester",
          postcode: defaultAddress?.postcode ?? "M1 1AA",
          country: defaultAddress?.country ?? "GB",
          phone: defaultAddress?.phone,
          deliveryMethod: "standard",
          deliveryMinor: 0,
        },
      });

      orderId = String(order.id);

      // Persist quote lines as order items linked to the enquiry's product
      for (const line of quoteLines) {
        await txCommerce.insertOrderItem({
          orderId: order.id,
          productId: enquiry.productId,
          qty: line.quantity,
          unitPrice: money(line.unitPriceMinor),
          isBulk: true,
        });
      }

      await txCommerce.updateBulkEnquiryState(enquiry.id, "converted");
    });

    logger.info("bulk_enquiry_converted", {
      enquiryId: id,
      orderId,
      customerId: session.identity.user.id,
    });

    return NextResponse.json({ ok: true, data: { orderId } }, { status: 201 });
  } catch (err) {
    logger.error("bulk_enquiry_convert_error", {
      userId: session.identity.user.id,
      id,
      error: err instanceof Error ? err.message : String(err),
    });
    return appErrorResponse(err);
  }
}
