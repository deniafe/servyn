import "server-only";
import { NextRequest, NextResponse } from "next/server";
import { asVendorId } from "@servyn/core";
import { getDb } from "@servyn/db";
import { createPaymentsRepository } from "@servyn/domain-payments";
import { createLogger } from "@servyn/observability";
import { requireRole } from "@/lib/auth";
import { enforceRateLimit, appErrorResponse } from "@/lib/api-guard";

const logger = createLogger({ service: "web", module: "api.vendor.earnings" });

export async function GET(req: NextRequest): Promise<NextResponse> {
  const gate = await requireRole("vendor", { requireMfa: true, returnTo: "/vendor/earnings" });
  if (!gate.allowed) {
    return NextResponse.json(
      { ok: false, error: { code: "FORBIDDEN", message: "Vendor role with MFA required." } },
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

  const cursorParam = req.nextUrl.searchParams.get("cursor");
  let cursor: Date | undefined;
  if (cursorParam !== null && cursorParam.length > 0) {
    const parsed = new Date(cursorParam);
    if (Number.isNaN(parsed.getTime())) {
      return NextResponse.json(
        { ok: false, error: { code: "VALIDATION_ERROR", message: "Invalid cursor timestamp." } },
        { status: 400 },
      );
    }
    cursor = parsed;
  }

  try {
    const earnings = await createPaymentsRepository(getDb()).getVendorEarnings(
      asVendorId(vendor.id as string),
      { cursor, limit: 50 },
    );
    logger.info("vendor_earnings_fetched", {
      vendorId: vendor.id,
      transactionCount: earnings.transactions.length,
    });
    return NextResponse.json({ ok: true, data: earnings });
  } catch (err) {
    logger.error("vendor_earnings_error", {
      vendorId: vendor.id,
      error: err instanceof Error ? err.message : String(err),
    });
    return appErrorResponse(err);
  }
}
