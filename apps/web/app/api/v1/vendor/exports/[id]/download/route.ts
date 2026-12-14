import "server-only";
import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@servyn/db";
import { createAdminRepository } from "@servyn/domain-admin";
import { asUserId } from "@servyn/core";
import { createLogger } from "@servyn/observability";
import { requireRole } from "@/lib/auth";
import { appErrorResponse } from "@/lib/api-guard";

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

    // In dev without R2 configured, return a stub response
    const r2AccountId = process.env["R2_ACCOUNT_ID"];
    const r2AccessKey = process.env["R2_ACCESS_KEY_ID"];
    const r2SecretKey = process.env["R2_SECRET_ACCESS_KEY"];
    const r2Bucket = process.env["R2_PRIVATE_BUCKET"];

    if (!r2AccountId || !r2AccessKey || !r2SecretKey || !r2Bucket) {
      logger.warn("r2_not_configured_dev_stub", { exportJobId: id });
      return NextResponse.json({ ok: true, data: { url: null, dev: true } });
    }

    // Generate time-limited signed URL (15 minutes)
    const { S3Client, GetObjectCommand } = await import("@aws-sdk/client-s3");
    const { getSignedUrl } = await import("@aws-sdk/s3-request-presigner");

    const s3 = new S3Client({
      region: "auto",
      endpoint: `https://${r2AccountId}.r2.cloudflarestorage.com`,
      credentials: { accessKeyId: r2AccessKey, secretAccessKey: r2SecretKey },
    });

    const command = new GetObjectCommand({ Bucket: r2Bucket, Key: job.objectKey });
    const url = await getSignedUrl(s3, command, { expiresIn: 900 });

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
