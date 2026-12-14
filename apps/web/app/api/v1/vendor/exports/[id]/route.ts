import "server-only";
import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@servyn/db";
import { createAdminRepository } from "@servyn/domain-admin";
import { asUserId } from "@servyn/core";
import { createLogger } from "@servyn/observability";
import { ExportJobDtoSchema } from "@servyn/shared";
import { requireRole } from "@/lib/auth";
import { appErrorResponse } from "@/lib/api-guard";

const logger = createLogger({ service: "web", module: "api.vendor.exports.id" });

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const gate = await requireRole("vendor", { returnTo: "/vendor/exports" });
  if (!gate.allowed) {
    return NextResponse.json(
      { ok: false, error: { code: "FORBIDDEN", message: "Vendor role required." } },
      { status: 403 },
    );
  }
  const session = gate.session;
  const { id } = await params;

  try {
    const adminRepo = createAdminRepository(getDb());
    const job = await adminRepo.findExportJobsByVendorId(asUserId(session.identity.user.id as string));
    const found = job.find((j) => j.id === id);

    if (!found) {
      return NextResponse.json(
        { ok: false, error: { code: "NOT_FOUND", message: "Export job not found." } },
        { status: 404 },
      );
    }

    const dto = ExportJobDtoSchema.parse({
      id: found.id,
      kind: found.kind,
      format: found.format,
      state: found.state,
      rangeFrom: found.rangeFrom.toISOString(),
      rangeTo: found.rangeTo.toISOString(),
      createdAt: found.createdAt.toISOString(),
    });

    return NextResponse.json({ ok: true, data: { export: dto } });
  } catch (err) {
    logger.error("vendor_export_get_error", {
      exportId: id,
      error: err instanceof Error ? err.message : String(err),
    });
    return appErrorResponse(err);
  }
}
