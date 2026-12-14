import "server-only";
import { NextResponse } from "next/server";
import { asVendorId } from "@servyn/core";
import { getDb } from "@servyn/db";
import { createPaymentsRepository } from "@servyn/domain-payments";
import { createLogger } from "@servyn/observability";
import { VendorStatementDtoSchema } from "@servyn/shared";
import { requireRole } from "@/lib/auth";
import { enforceRateLimit, appErrorResponse } from "@/lib/api-guard";

const logger = createLogger({ service: "web", module: "api.vendor.statements" });

export async function GET(): Promise<NextResponse> {
  const gate = await requireRole("vendor", { returnTo: "/vendor/exports" });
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

  try {
    const paymentsRepo = createPaymentsRepository(getDb());
    const rawStatements = await paymentsRepo.getVendorStatements(asVendorId(vendor.id as string));
    const statements = rawStatements.map((s) => VendorStatementDtoSchema.parse(s));

    logger.info("vendor_statements_fetched", { vendorId: vendor.id, count: statements.length });

    return NextResponse.json({ ok: true, data: { statements } });
  } catch (err) {
    logger.error("vendor_statements_error", {
      vendorId: vendor.id,
      error: err instanceof Error ? err.message : String(err),
    });
    return appErrorResponse(err);
  }
}
