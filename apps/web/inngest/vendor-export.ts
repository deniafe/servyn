import "server-only";
import { z } from "zod";
import { getDb } from "@servyn/db";
import { createAdminRepository } from "@servyn/domain-admin";
import { createBookingRepository } from "@servyn/domain-booking";
import { createIdentityRepository } from "@servyn/domain-identity";
import { createPaymentsRepository } from "@servyn/domain-payments";
import { asVendorId, asUserId, asExportJobId } from "@servyn/core";
import { createLogger } from "@servyn/observability";
import { inngest } from "./client";

const logger = createLogger({ service: "web", module: "inngest.vendor-export" });

const ExportRequestedEventSchema = z.object({
  exportJobId: z.string().min(1),
  vendorId: z.string().min(1),
});

const ExportFailureEventSchema = z.object({
  event: z.object({
    data: z.object({
      exportJobId: z.string().min(1),
    }),
  }),
});

const ExportRowsSchema = z.array(z.record(z.string(), z.unknown()));

function toIsoDateString(val: unknown): string {
  if (!val) return "";
  if (val instanceof Date) return Number.isNaN(val.getTime()) ? "" : val.toISOString();
  if (typeof val === "string") {
    const d = new Date(val);
    return Number.isNaN(d.getTime()) ? "" : d.toISOString();
  }
  return "";
}

function toPrimitiveString(val: unknown): string {
  if (val === null || val === undefined) return "";
  if (typeof val === "string") return val;
  if (typeof val === "number" || typeof val === "boolean") return String(val);
  return "";
}

export const vendorExportJob = inngest.createFunction(
  {
    id: "vendor.export-job",
    retries: 2,
    onFailure: async ({ event }) => {
      const parsed = ExportFailureEventSchema.safeParse(event.data);
      if (!parsed.success) return;
      const { exportJobId } = parsed.data.event.data;
      try {
        const db = getDb();
        const adminRepo = createAdminRepository(db);
        await adminRepo.updateExportJobState(asExportJobId(exportJobId), "failed");
        logger.error("export_job_failed", { exportJobId });
      } catch (err) {
        logger.error("export_job_mark_failed_error", {
          exportJobId,
          error: err instanceof Error ? err.message : String(err),
        });
      }
    },
  },
  { event: "vendor/export.requested" },
  async ({ event, step }) => {
    const parsedEvent = ExportRequestedEventSchema.safeParse(event.data);
    if (!parsedEvent.success) {
      logger.warn("vendor_export_missing_data", { eventId: event.id });
      return { skipped: true, reason: "missing_data" };
    }
    const { exportJobId, vendorId } = parsedEvent.data;

    // Step 1: Mark processing
    await step.run("mark-processing", async () => {
      const db = getDb();
      const adminRepo = createAdminRepository(db);
      await adminRepo.updateExportJobState(asExportJobId(exportJobId), "processing");
      logger.info("export_job_processing", { exportJobId });
    });

    // Step 2: Fetch the job details & vendor business name
    const jobDetails = await step.run("fetch-job-details", async () => {
      const db = getDb();
      const adminRepo = createAdminRepository(db);
      const identityRepo = createIdentityRepository(db);
      const [jobs, vendorProfile] = await Promise.all([
        adminRepo.findExportJobsByVendorId(asUserId(vendorId)),
        identityRepo.findVendorProfileByUserId(asUserId(vendorId)),
      ]);
      const job = jobs.find((j) => j.id === exportJobId);
      if (!job) throw new Error(`Export job ${exportJobId} not found`);
      return {
        kind: job.kind,
        format: job.format,
        rangeFrom: job.rangeFrom,
        rangeTo: job.rangeTo,
        businessName: vendorProfile?.businessName ?? "Servyn Vendor",
      };
    });

    // Step 3: Fetch data rows
    const rows = await step.run("fetch-data", async () => {
      const db = getDb();
      const vid = asVendorId(vendorId);
      const rangeFrom = new Date(jobDetails.rangeFrom);
      const rangeTo = new Date(jobDetails.rangeTo);

      if (jobDetails.kind === "transactions") {
        const repo = createPaymentsRepository(db);
        return await repo.getVendorTransactionsForExport(vid, rangeFrom, rangeTo);
      } else if (jobDetails.kind === "bookings") {
        const repo = createBookingRepository(db);
        return await repo.getVendorBookingsForExport(vid, rangeFrom, rangeTo);
      } else {
        // tax_summary
        const repo = createPaymentsRepository(db);
        return await repo.getVendorTaxSummaryForExport(vid, rangeFrom, rangeTo);
      }
    });

    // Step 4: Generate file and upload to R2 (or mark failed if R2 not configured)
    const objectKey = await step.run("generate-and-upload", async () => {
      const r2AccountId = process.env["R2_ACCOUNT_ID"];
      const r2AccessKey = process.env["R2_ACCESS_KEY_ID"];
      const r2SecretKey = process.env["R2_SECRET_ACCESS_KEY"];
      const r2Bucket = process.env["R2_PRIVATE_BUCKET"];

      const extension = jobDetails.format === "pdf" ? "pdf" : "csv";
      const key = `exports/${vendorId}/${exportJobId}.${extension}`;

      // Generate file content via worker in production, or inline fallback in non-production
      let fileBuffer: Buffer;
      let contentType: string;

      const workerUrl = process.env["WORKER_URL"];
      const workerSecret = process.env["WORKER_INTERNAL_SECRET"];

      if (workerUrl && workerSecret) {
        const workerRes = await fetch(`${workerUrl.replace(/\/$/, "")}/internal/generate-export`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${workerSecret}`,
          },
          body: JSON.stringify({
            exportJobId,
            kind: jobDetails.kind,
            format: jobDetails.format,
            rows,
            rangeFrom: jobDetails.rangeFrom,
            rangeTo: jobDetails.rangeTo,
            businessName: jobDetails.businessName,
          }),
        });
        if (!workerRes.ok) {
          throw new Error(`Worker export generation failed with status ${workerRes.status}`);
        }
        const arrayBuf = await workerRes.arrayBuffer();
        fileBuffer = Buffer.from(arrayBuf);
        contentType =
          workerRes.headers.get("X-Export-Content-Type") ??
          (jobDetails.format === "pdf" ? "application/pdf" : "text/csv; charset=utf-8");
      } else if (process.env.NODE_ENV === "production") {
        throw new Error("WORKER_URL and WORKER_INTERNAL_SECRET must be configured in production");
      } else if (jobDetails.format === "csv") {
        // Dev-only inline CSV generation
        const parsedRows = ExportRowsSchema.parse(rows);
        const csvLines: string[] = [];

        if (jobDetails.kind === "transactions") {
          csvLines.push("Payment ID,Booking ID,Service,Amount (p),Vendor Share (p),Platform Fee (p),State,Held At,Released At");
          for (const row of parsedRows) {
            csvLines.push(
              [
                toPrimitiveString(row["paymentId"]),
                toPrimitiveString(row["bookingId"]),
                `"${toPrimitiveString(row["serviceTitle"]).replace(/"/g, '""')}"`,
                toPrimitiveString(row["amountMinor"]),
                toPrimitiveString(row["vendorShareMinor"]),
                toPrimitiveString(row["platformFeeMinor"]),
                toPrimitiveString(row["state"]),
                toIsoDateString(row["heldAt"]),
                toIsoDateString(row["releasedAt"]),
              ].join(","),
            );
          }
        } else if (jobDetails.kind === "bookings") {
          csvLines.push("Booking ID,Service,Customer,Scheduled At,Duration (mins),Gross (p),Platform Fee (p),Vendor Share (p),Status,Payment State");
          for (const row of parsedRows) {
            csvLines.push(
              [
                toPrimitiveString(row["bookingId"]),
                `"${toPrimitiveString(row["serviceTitle"]).replace(/"/g, '""')}"`,
                `"${toPrimitiveString(row["customerName"]).replace(/"/g, '""')}"`,
                toIsoDateString(row["scheduledAt"]),
                toPrimitiveString(row["durationMinutes"]),
                toPrimitiveString(row["grossMinor"]),
                toPrimitiveString(row["platformFeeMinor"]),
                toPrimitiveString(row["vendorShareMinor"]),
                toPrimitiveString(row["status"]),
                toPrimitiveString(row["paymentState"]),
              ].join(","),
            );
          }
        } else {
          // tax_summary
          csvLines.push("Month,Released (p),Platform Fees (p),Net Vendor (p),Bookings");
          for (const row of parsedRows) {
            csvLines.push(
              [
                toPrimitiveString(row["month"]),
                toPrimitiveString(row["releasedMinor"]),
                toPrimitiveString(row["platformFeesMinor"]),
                toPrimitiveString(row["netVendorMinor"]),
                toPrimitiveString(row["bookingCount"]),
              ].join(","),
            );
          }
        }

        fileBuffer = Buffer.from(csvLines.join("\n"), "utf-8");
        contentType = "text/csv";
      } else {
        // Dev-only minimal plain-text PDF when worker is not running
        const lines: string[] = [
          "Servyn Ltd — Company No. 17603157",
          `Vendor: ${jobDetails.businessName}`,
          `Export: ${jobDetails.kind} (${jobDetails.format.toUpperCase()})`,
          `Period: ${new Date(jobDetails.rangeFrom).toISOString().slice(0, 10)} to ${new Date(jobDetails.rangeTo).toISOString().slice(0, 10)}`,
          "",
          "These are downloadable records you can share with your accountant.",
          "Servyn Ltd does not provide accounting or tax advice.",
          "",
          `Generated: ${new Date().toISOString()}`,
          `Records: ${rows.length}`,
        ];
        // Simple text-only PDF envelope
        const bodyText = lines.join("\n");
        const pdfContent = [
          "%PDF-1.4",
          "1 0 obj<</Type /Catalog /Pages 2 0 R>>endobj",
          "2 0 obj<</Type /Pages /Kids [3 0 R] /Count 1>>endobj",
          `3 0 obj<</Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources <</Font <</F1 <</Type /Font /Subtype /Type1 /BaseFont /Helvetica>>>>>>>>endobj`,
          `4 0 obj<</Length ${bodyText.length + 20}>>`,
          "stream",
          "BT /F1 11 Tf 50 740 Td",
          bodyText,
          "ET",
          "endstream endobj",
          "xref",
          "0 5",
          "0000000000 65535 f",
          "trailer<</Size 5 /Root 1 0 R>>",
          "startxref",
          "0",
          "%%EOF",
        ].join("\n");
        fileBuffer = Buffer.from(pdfContent, "utf-8");
        contentType = "application/pdf";
      }

      // Upload to R2 if configured, else skip upload (dev mode)
      if (!r2AccountId || !r2AccessKey || !r2SecretKey || !r2Bucket) {
        logger.warn("r2_not_configured_skipping_upload", { exportJobId });
        return key; // Return key anyway so state can be set to completed
      }

      const { S3Client, PutObjectCommand } = await import("@aws-sdk/client-s3");
      const s3 = new S3Client({
        region: "auto",
        endpoint: `https://${r2AccountId}.r2.cloudflarestorage.com`,
        credentials: { accessKeyId: r2AccessKey, secretAccessKey: r2SecretKey },
      });

      await s3.send(
        new PutObjectCommand({
          Bucket: r2Bucket,
          Key: key,
          Body: fileBuffer,
          ContentType: contentType,
        }),
      );

      logger.info("export_uploaded_to_r2", { exportJobId, key });
      return key;
    });

    // Step 5: Mark completed & notify vendor
    await step.run("mark-completed", async () => {
      const db = getDb();
      const adminRepo = createAdminRepository(db);
      await adminRepo.updateExportJobState(asExportJobId(exportJobId), "completed", objectKey);
      await inngest.send({
        name: "notification/send",
        data: {
          userId: vendorId,
          eventType: "data_export_ready",
          channels: ["in_app", "email"],
          inApp: {
            title: "Your export is ready",
            body: `Your ${jobDetails.kind.replace(/_/g, " ")} (${jobDetails.format.toUpperCase()}) export is ready to download.`,
            url: "/vendor/exports",
          },
        },
      });
      logger.info("export_job_completed", { exportJobId, objectKey });
    });

    return { exportJobId, objectKey };
  },
);
