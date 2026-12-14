import "server-only";
import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@servyn/db";
import { createAdminRepository } from "@servyn/domain-admin";
import { asUserId } from "@servyn/core";
import { createLogger } from "@servyn/observability";
import { requireRole } from "@/lib/auth";
import { appErrorResponse } from "@/lib/api-guard";
import { generateR2PresignedUrl, getR2Config } from "@/lib/r2-presign";
import { generateVendorExportContent } from "@/lib/vendor-export-generator";

const logger = createLogger({ service: "web", module: "api.vendor.exports.download" });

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
    const jobs = await adminRepo.findExportJobsByVendorId(asUserId(session.identity.user.id as string));
    const job = jobs.find((j) => j.id === id);

    if (!job) {
      return NextResponse.json(
        { ok: false, error: { code: "NOT_FOUND", message: "Export job not found." } },
        { status: 404 },
      );
    }

    if (job.state !== "completed" || !job.objectKey) {
      return NextResponse.json(
        { ok: false, error: { code: "NOT_READY", message: "Export is not ready for download yet." } },
        { status: 409 },
      );
    }

    const r2Config = getR2Config();
    const isInline = job.objectKey.startsWith("inline:");

    if (isInline || !r2Config) {
      const vendor = session.identity.vendorProfile;
      if (
        !vendor ||
        (job.kind !== "transactions" && job.kind !== "bookings" && job.kind !== "tax_summary")
      ) {
        return NextResponse.json(
          { ok: false, error: { code: "NOT_FOUND", message: "Export content unavailable." } },
          { status: 404 },
        );
      }

      const generated = await generateVendorExportContent({
        kind: job.kind,
        format: job.format,
        rangeFrom: job.rangeFrom,
        rangeTo: job.rangeTo,
        vendorProfileId: vendor.id as string,
        businessName: vendor.businessName ?? "Servyn Vendor",
      });

      return new NextResponse(new Uint8Array(generated.buffer), {
        status: 200,
        headers: {
          "Content-Type": generated.contentType,
          "Content-Disposition": `attachment; filename="${generated.filename}"`,
          "Cache-Control": "private, no-store",
        },
      });
    }

    const url = generateR2PresignedUrl(r2Config, {
      method: "GET",
      objectKey: job.objectKey,
      expiresIn: 900,
    });

    logger.info("export_download_signed", { exportJobId: id, vendorId: session.identity.user.id });

    return NextResponse.redirect(url, { status: 302 });
  } catch (err) {
    logger.error("vendor_export_download_error", {
      exportId: id,
      error: err instanceof Error ? err.message : String(err),
    });
    return appErrorResponse(err);
  }
}
