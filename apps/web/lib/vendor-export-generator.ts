import "server-only";
import { z } from "zod";
import { getDb } from "@servyn/db";
import { createBookingRepository } from "@servyn/domain-booking";
import { createPaymentsRepository } from "@servyn/domain-payments";
import { asVendorId } from "@servyn/core";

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

export interface GenerateVendorExportParams {
  kind: "transactions" | "bookings" | "tax_summary";
  format: "csv" | "pdf";
  rangeFrom: Date;
  rangeTo: Date;
  vendorProfileId: string;
  businessName: string;
}

export async function generateVendorExportContent(
  params: GenerateVendorExportParams,
): Promise<{ buffer: Buffer; contentType: string; filename: string }> {
  const { kind, format, rangeFrom, rangeTo, vendorProfileId, businessName } = params;
  const db = getDb();
  const vid = asVendorId(vendorProfileId);

  let rows: unknown[];
  if (kind === "transactions") {
    rows = await createPaymentsRepository(db).getVendorTransactionsForExport(
      vid,
      rangeFrom,
      rangeTo,
    );
  } else if (kind === "bookings") {
    rows = await createBookingRepository(db).getVendorBookingsForExport(
      vid,
      rangeFrom,
      rangeTo,
    );
  } else {
    rows = await createPaymentsRepository(db).getVendorTaxSummaryForExport(
      vid,
      rangeFrom,
      rangeTo,
    );
  }

  const fromLabel = rangeFrom.toISOString().slice(0, 10);
  const toLabel = rangeTo.toISOString().slice(0, 10);
  const filename = `servyn-${kind}-${fromLabel}-to-${toLabel}.${format}`;

  if (format === "csv") {
    const parsedRows = ExportRowsSchema.parse(rows);
    const csvLines: string[] = [];

    if (kind === "transactions") {
      csvLines.push(
        "Payment ID,Booking ID,Service,Amount (p),Vendor Share (p),Platform Fee (p),State,Held At,Released At",
      );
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
    } else if (kind === "bookings") {
      csvLines.push(
        "Booking ID,Service,Customer,Scheduled At,Duration (mins),Gross (p),Platform Fee (p),Vendor Share (p),Status,Payment State",
      );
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

    return {
      buffer: Buffer.from(csvLines.join("\n"), "utf-8"),
      contentType: "text/csv; charset=utf-8",
      filename,
    };
  }

  const lines: string[] = [
    "Servyn Ltd — Company No. 17603157",
    `Vendor: ${businessName}`,
    `Export: ${kind} (${format.toUpperCase()})`,
    `Period: ${fromLabel} to ${toLabel}`,
    "",
    "These are downloadable records you can share with your accountant.",
    "Servyn Ltd does not provide accounting or tax advice.",
    "",
    `Generated: ${new Date().toISOString()}`,
    `Records: ${rows.length}`,
  ];
  const pdfStreamContent = lines
    .map((line, idx) => {
      const escaped = line.replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
      return idx === 0 ? `(${escaped}) Tj` : `0 -16 Td (${escaped}) Tj`;
    })
    .join("\n");
  const streamBody = `BT /F1 11 Tf 50 740 Td\n${pdfStreamContent}\nET`;
  const pdfContent = [
    "%PDF-1.4",
    "1 0 obj<</Type /Catalog /Pages 2 0 R>>endobj",
    "2 0 obj<</Type /Pages /Kids [3 0 R] /Count 1>>endobj",
    "3 0 obj<</Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources <</Font <</F1 <</Type /Font /Subtype /Type1 /BaseFont /Helvetica>>>>>>>>endobj",
    `4 0 obj<</Length ${Buffer.byteLength(streamBody, "utf-8")}>>`,
    "stream",
    streamBody,
    "endstream endobj",
    "xref",
    "0 5",
    "0000000000 65535 f",
    "trailer<</Size 5 /Root 1 0 R>>",
    "startxref",
    "0",
    "%%EOF",
  ].join("\n");

  return {
    buffer: Buffer.from(pdfContent, "utf-8"),
    contentType: "application/pdf",
    filename,
  };
}
