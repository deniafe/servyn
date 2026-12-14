import "server-only";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@servyn/db";
import { createAdminRepository } from "@servyn/domain-admin";
import { asExportJobId, asUserId } from "@servyn/core";
import { createLogger } from "@servyn/observability";
import { ExportJobDtoSchema, type ExportJobDto } from "@servyn/shared";
import { requireRole } from "@/lib/auth";
import { enforceRateLimit, appErrorResponse } from "@/lib/api-guard";
import { generateR2PresignedUrl, getR2Config } from "@/lib/r2-presign";
import { generateVendorExportContent } from "@/lib/vendor-export-generator";
import { inngest } from "@/inngest/client";

const logger = createLogger({ service: "web", module: "api.vendor.exports" });

const CreateExportBodySchema = z.object({
  kind: z.enum(["transactions", "bookings", "tax_summary"]),
  format: z.enum(["csv", "pdf"]),
  rangeFrom: z.string().datetime({ offset: true }).or(z.string().regex(/^\d{4}-\d{2}-\d{2}$/)),
  rangeTo: z.string().datetime({ offset: true }).or(z.string().regex(/^\d{4}-\d{2}-\d{2}$/)),
});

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
    const adminRepo = createAdminRepository(getDb());
    const jobs = await adminRepo.findExportJobsByVendorId(asUserId(session.identity.user.id as string));
    const exports: ExportJobDto[] = jobs.map((j) =>
      ExportJobDtoSchema.parse({
        id: j.id,
        kind: j.kind,
        format: j.format,
        state: j.state,
        rangeFrom: j.rangeFrom.toISOString(),
        rangeTo: j.rangeTo.toISOString(),
        createdAt: j.createdAt.toISOString(),
      }),
    );
    return NextResponse.json({ ok: true, data: { exports } });
  } catch (err) {
    logger.error("vendor_exports_list_error", {
      vendorId: vendor.id,
      error: err instanceof Error ? err.message : String(err),
    });
    return appErrorResponse(err);
  }
}

export async function POST(req: NextRequest): Promise<NextResponse> {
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

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { ok: false, error: { code: "VALIDATION_ERROR", message: "Invalid JSON body." } },
      { status: 400 },
    );
  }

  const parsed = CreateExportBodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: "VALIDATION_ERROR",
          message: parsed.error.issues[0]?.message ?? "Invalid export request.",
        },
      },
      { status: 400 },
    );
  }

  const { kind, format, rangeFrom: rangeFromStr, rangeTo: rangeToStr } = parsed.data;
  const dateOnlyRe = /^\d{4}-\d{2}-\d{2}$/;
  const rangeFrom = new Date(dateOnlyRe.test(rangeFromStr) ? `${rangeFromStr}T00:00:00.000Z` : rangeFromStr);
  const rangeTo = new Date(dateOnlyRe.test(rangeToStr) ? `${rangeToStr}T23:59:59.999Z` : rangeToStr);

  const rangeDays = (rangeTo.getTime() - rangeFrom.getTime()) / (1000 * 60 * 60 * 24);
  if (rangeDays > 366) {
    return NextResponse.json(
      { ok: false, error: { code: "VALIDATION_ERROR", message: "Date range may not exceed 366 days." } },
      { status: 400 },
    );
  }
  if (rangeFrom > rangeTo) {
    return NextResponse.json(
      { ok: false, error: { code: "VALIDATION_ERROR", message: "rangeFrom must be before rangeTo." } },
      { status: 400 },
    );
  }

  try {
    const adminRepo = createAdminRepository(getDb());
    const job = await adminRepo.insertExportJob({
      vendorId: session.identity.user.id as string,
      kind,
      format,
      state: "pending",
      rangeFrom,
      rangeTo,
    });

    let queuedViaInngest = false;
    if (process.env["INNGEST_EVENT_KEY"]?.trim()) {
      try {
        await inngest.send({
          name: "vendor/export.requested",
          data: { exportJobId: job.id, vendorId: session.identity.user.id as string },
        });
        queuedViaInngest = true;
      } catch (inngestErr) {
        logger.warn("inngest_send_failed_falling_back_to_sync_export", {
          exportJobId: job.id,
          error: inngestErr instanceof Error ? inngestErr.message : String(inngestErr),
        });
      }
    }

    if (!queuedViaInngest) {
      let objectKey = `inline:${job.id}.${format}`;
      const r2Config = getR2Config();
      if (r2Config) {
        try {
          const generated = await generateVendorExportContent({
            kind,
            format,
            rangeFrom,
            rangeTo,
            vendorProfileId: vendor.id as string,
            businessName: vendor.businessName ?? "Servyn Vendor",
          });
          const key = `exports/${session.identity.user.id as string}/${job.id}.${format}`;
          const putUrl = generateR2PresignedUrl(r2Config, {
            method: "PUT",
            objectKey: key,
            expiresIn: 300,
            contentType: generated.contentType,
          });
          const putRes = await fetch(putUrl, {
            method: "PUT",
            headers: { "Content-Type": generated.contentType },
            body: new Uint8Array(generated.buffer),
          });
          if (putRes.ok) {
            objectKey = key;
          }
        } catch (uploadErr) {
          logger.warn("sync_export_r2_upload_failed_using_inline", {
            exportJobId: job.id,
            error: uploadErr instanceof Error ? uploadErr.message : String(uploadErr),
          });
        }
      }
      await adminRepo.updateExportJobState(asExportJobId(job.id), "completed", objectKey);
    }

    logger.info("export_job_created", {
      vendorId: vendor.id,
      exportJobId: job.id,
      kind,
      format,
      queuedViaInngest,
    });

    return NextResponse.json({ ok: true, data: { exportJobId: job.id } }, { status: 201 });
  } catch (err) {
    logger.error("vendor_export_create_error", {
      vendorId: vendor.id,
      error: err instanceof Error ? err.message : String(err),
    });
    return appErrorResponse(err);
  }
}
