import "server-only";
import { NextRequest, NextResponse } from "next/server";
import { asVendorId } from "@servyn/core";
import { getDb } from "@servyn/db";
import { createBookingRepository } from "@servyn/domain-booking";
import { createLogger } from "@servyn/observability";
import { VendorBookingItemDtoSchema, type VendorBookingItemDto } from "@servyn/shared";
import { requireRole } from "@/lib/auth";
import { enforceRateLimit, appErrorResponse } from "@/lib/api-guard";

const logger = createLogger({ service: "web", module: "api.vendor.bookings" });

export async function GET(req: NextRequest): Promise<NextResponse> {
  const gate = await requireRole("vendor", { returnTo: "/vendor/bookings" });
  if (!gate.allowed) {
    return NextResponse.json(
      { ok: false, error: { code: "FORBIDDEN", message: "Vendor role required." } },
      { status: 403 },
    );
  }
  const session = gate.session;
  const rateLimited = await enforceRateLimit("api", session.identity.user.id as string);
  if (rateLimited) return rateLimited;

  const vendor = session.identity.vendorProfile;
  if (!vendor) {
    return NextResponse.json(
      { ok: false, error: { code: "FORBIDDEN", message: "Vendor profile not found." } },
      { status: 403 },
    );
  }

  const params = req.nextUrl.searchParams;
  const status = params.get("status") ?? "all";
  const fromParam = params.get("from");
  const toParam = params.get("to");
  const limitParam = params.get("limit");
  const cursor = params.get("cursor") ?? undefined;

  const from = fromParam ? new Date(fromParam) : new Date(Date.now() - 90 * 24 * 60 * 60 * 1000);
  const to = toParam ? new Date(toParam) : new Date(Date.now() + 90 * 24 * 60 * 60 * 1000);
  const limit = limitParam ? Math.min(100, Math.max(1, parseInt(limitParam, 10))) : 50;

  if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime())) {
    return NextResponse.json(
      { ok: false, error: { code: "VALIDATION_ERROR", message: "Invalid date filter." } },
      { status: 400 },
    );
  }

  try {
    const repo = createBookingRepository(getDb());
    const result = await repo.listBookingsForVendor(asVendorId(vendor.id as string), {
      status,
      from,
      to,
      limit,
      cursor,
    });

    const bookings: VendorBookingItemDto[] = result.items.map((item) =>
      VendorBookingItemDtoSchema.parse({
        id: item.id,
        status: item.status,
        serviceTitle: item.serviceTitle,
        customerName: item.customerDisplayName,
        scheduledAtIso: item.scheduledAt.toISOString(),
        durationMinutes: item.durationMinutes,
        grossMinor: item.grossMinor,
        platformFeeMinor: item.platformFeeMinor,
        vendorShareMinor: item.vendorShareMinor,
        paymentState: item.paymentState,
        autoReleaseAtIso: item.autoReleaseAt?.toISOString() ?? null,
        notes: item.notes,
        conversationId: item.conversationId,
        hasChildcareDetails: item.hasChildcareDetails,
        disputeId: item.disputeId,
      }),
    );

    logger.info("vendor_bookings_fetched", {
      vendorId: vendor.id,
      count: bookings.length,
      status,
    });

    return NextResponse.json({ ok: true, data: { bookings, nextCursor: result.nextCursor } });
  } catch (err) {
    logger.error("vendor_bookings_error", {
      vendorId: vendor.id,
      error: err instanceof Error ? err.message : String(err),
    });
    return appErrorResponse(err);
  }
}
