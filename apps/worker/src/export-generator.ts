import React from "react";
import Papa from "papaparse";
import { Document, Page, StyleSheet, Text, View, renderToBuffer } from "@react-pdf/renderer";

export type ExportKind = "transactions" | "bookings" | "tax_summary";
export type ExportFormat = "csv" | "pdf";

export interface GenerateExportInput {
  exportJobId: string;
  kind: ExportKind;
  format: ExportFormat;
  rows: Array<Record<string, unknown>>;
  rangeFrom?: string | undefined;
  rangeTo?: string | undefined;
  businessName?: string | undefined;
}

function formatPence(minor: unknown): string {
  const n = typeof minor === "number" && Number.isFinite(minor) ? minor : 0;
  return `£${(n / 100).toFixed(2)}`;
}

function formatDateCell(val: unknown): string {
  if (!val) return "—";
  if (typeof val === "string" || val instanceof Date) {
    const d = new Date(val);
    if (!Number.isNaN(d.getTime())) {
      return d.toISOString().slice(0, 10);
    }
  }
  return strVal(val);
}

function strVal(val: unknown, fallback = "—"): string {
  if (val === null || val === undefined || val === "") return fallback;
  if (typeof val === "string") return val;
  if (typeof val === "number" || typeof val === "boolean") return String(val);
  return JSON.stringify(val);
}

function numVal(val: unknown): number {
  return typeof val === "number" && Number.isFinite(val) ? val : 0;
}

interface NormalizedLineItem {
  date: string;
  service: string;
  grossMinor: number;
  platformFeeMinor: number;
  vendorShareMinor: number;
  status: string;
}

function normalizeRowsForPdf(
  kind: ExportKind,
  rows: Array<Record<string, unknown>>,
): NormalizedLineItem[] {
  if (kind === "transactions") {
    return rows.map((r) => ({
      date: formatDateCell(r["releasedAt"] ?? r["heldAt"]),
      service: strVal(r["serviceTitle"], "Service"),
      grossMinor: numVal(r["amountMinor"]),
      platformFeeMinor: numVal(r["platformFeeMinor"]),
      vendorShareMinor: numVal(r["vendorShareMinor"]),
      status: strVal(r["state"]),
    }));
  }
  if (kind === "bookings") {
    return rows.map((r) => ({
      date: formatDateCell(r["scheduledAt"]),
      service: strVal(r["serviceTitle"], "Service"),
      grossMinor: numVal(r["grossMinor"]),
      platformFeeMinor: numVal(r["platformFeeMinor"]),
      vendorShareMinor: numVal(r["vendorShareMinor"]),
      status: strVal(r["status"]),
    }));
  }
  // tax_summary
  return rows.map((r) => {
    const released = numVal(r["releasedMinor"]);
    const fees = numVal(r["platformFeesMinor"]);
    const net = numVal(r["netVendorMinor"]);
    const count = numVal(r["bookingCount"]);
    return {
      date: strVal(r["month"]),
      service: `${count} booking${count === 1 ? "" : "s"}`,
      grossMinor: released + fees,
      platformFeeMinor: fees,
      vendorShareMinor: net,
      status: "released",
    };
  });
}

function normalizeRowsForCsv(
  kind: ExportKind,
  rows: Array<Record<string, unknown>>,
): Array<Record<string, unknown>> {
  if (kind === "transactions") {
    return rows.map((r) => ({
      "Payment ID": strVal(r["paymentId"], ""),
      "Booking ID": strVal(r["bookingId"], ""),
      Service: strVal(r["serviceTitle"], ""),
      "Amount (p)": numVal(r["amountMinor"]),
      "Vendor Share (p)": numVal(r["vendorShareMinor"]),
      "Platform Fee (p)": numVal(r["platformFeeMinor"]),
      State: strVal(r["state"], ""),
      "Held At": r["heldAt"] ? formatDateCell(r["heldAt"]) : "",
      "Released At": r["releasedAt"] ? formatDateCell(r["releasedAt"]) : "",
    }));
  }
  if (kind === "bookings") {
    return rows.map((r) => ({
      "Booking ID": strVal(r["bookingId"], ""),
      Service: strVal(r["serviceTitle"], ""),
      Customer: strVal(r["customerName"], ""),
      "Scheduled At": r["scheduledAt"] ? formatDateCell(r["scheduledAt"]) : "",
      "Duration (mins)": numVal(r["durationMinutes"]),
      "Gross (p)": numVal(r["grossMinor"]),
      "Platform Fee (p)": numVal(r["platformFeeMinor"]),
      "Vendor Share (p)": numVal(r["vendorShareMinor"]),
      Status: strVal(r["status"], ""),
      "Payment State": strVal(r["paymentState"], ""),
    }));
  }
  // tax_summary
  return rows.map((r) => ({
    Month: strVal(r["month"], ""),
    "Released (p)": numVal(r["releasedMinor"]),
    "Platform Fees (p)": numVal(r["platformFeesMinor"]),
    "Net Vendor (p)": numVal(r["netVendorMinor"]),
    Bookings: numVal(r["bookingCount"]),
  }));
}

const styles = StyleSheet.create({
  page: {
    padding: 36,
    fontSize: 9,
    fontFamily: "Helvetica",
    color: "#182720",
  },
  header: {
    marginBottom: 16,
    borderBottomWidth: 1,
    borderBottomColor: "#E7DFCC",
    paddingBottom: 10,
  },
  brand: {
    fontSize: 16,
    fontWeight: "bold",
    color: "#0D3123",
  },
  companyMeta: {
    fontSize: 8,
    color: "#5D6F63",
    marginTop: 2,
  },
  titleRow: {
    marginBottom: 12,
  },
  title: {
    fontSize: 13,
    fontWeight: "bold",
    color: "#182720",
  },
  subtitle: {
    fontSize: 9,
    color: "#33463C",
    marginTop: 3,
  },
  tableHeader: {
    flexDirection: "row",
    backgroundColor: "#0D3123",
    color: "#F6C96F",
    paddingVertical: 6,
    paddingHorizontal: 6,
    fontWeight: "bold",
    fontSize: 8,
  },
  tableRow: {
    flexDirection: "row",
    borderBottomWidth: 1,
    borderBottomColor: "#E7DFCC",
    paddingVertical: 5,
    paddingHorizontal: 6,
  },
  totalRow: {
    flexDirection: "row",
    backgroundColor: "#FDF6E4",
    borderTopWidth: 1.5,
    borderTopColor: "#C88A1D",
    paddingVertical: 6,
    paddingHorizontal: 6,
    fontWeight: "bold",
  },
  colDate: { width: "16%" },
  colService: { width: "32%" },
  colGross: { width: "13%", textAlign: "right" },
  colFee: { width: "13%", textAlign: "right" },
  colShare: { width: "14%", textAlign: "right" },
  colStatus: { width: "12%", textAlign: "right" },
  footer: {
    position: "absolute",
    bottom: 28,
    left: 36,
    right: 36,
    borderTopWidth: 1,
    borderTopColor: "#E7DFCC",
    paddingTop: 8,
    fontSize: 8,
    color: "#5D6F63",
  },
});

const KIND_TITLES: Record<ExportKind, string> = {
  transactions: "Transactions Export",
  bookings: "Bookings Export",
  tax_summary: "Monthly Earnings Statement",
};

function buildExportDocument(input: GenerateExportInput) {
  const items = normalizeRowsForPdf(input.kind, input.rows);
  const totalGross = items.reduce((acc, i) => acc + i.grossMinor, 0);
  const totalFees = items.reduce((acc, i) => acc + i.platformFeeMinor, 0);
  const totalShare = items.reduce((acc, i) => acc + i.vendorShareMinor, 0);

  const periodLabel =
    input.rangeFrom && input.rangeTo
      ? `${input.rangeFrom.slice(0, 10)} to ${input.rangeTo.slice(0, 10)}`
      : "All selected records";

  return React.createElement(
    Document,
    null,
    React.createElement(
      Page,
      { size: "A4", style: styles.page },
      React.createElement(
        View,
        { style: styles.header },
        React.createElement(Text, { style: styles.brand }, "Servyn Ltd"),
        React.createElement(
          Text,
          { style: styles.companyMeta },
          "Company No. 17603157 · 5 Queens Chambers, John Dalton Street, Manchester, M2 6ET",
        ),
      ),
      React.createElement(
        View,
        { style: styles.titleRow },
        React.createElement(Text, { style: styles.title }, KIND_TITLES[input.kind]),
        React.createElement(
          Text,
          { style: styles.subtitle },
          `Vendor: ${input.businessName ?? "Servyn Vendor"} · Period: ${periodLabel}`,
        ),
      ),
      React.createElement(
        View,
        { style: styles.tableHeader },
        React.createElement(Text, { style: styles.colDate }, "Date"),
        React.createElement(Text, { style: styles.colService }, "Service"),
        React.createElement(Text, { style: styles.colGross }, "Gross"),
        React.createElement(Text, { style: styles.colFee }, "Platform fee"),
        React.createElement(Text, { style: styles.colShare }, "Vendor share"),
        React.createElement(Text, { style: styles.colStatus }, "Status"),
      ),
      ...items.map((item, idx) =>
        React.createElement(
          View,
          { key: String(idx), style: styles.tableRow },
          React.createElement(Text, { style: styles.colDate }, item.date),
          React.createElement(Text, { style: styles.colService }, item.service),
          React.createElement(Text, { style: styles.colGross }, formatPence(item.grossMinor)),
          React.createElement(Text, { style: styles.colFee }, formatPence(item.platformFeeMinor)),
          React.createElement(Text, { style: styles.colShare }, formatPence(item.vendorShareMinor)),
          React.createElement(Text, { style: styles.colStatus }, item.status),
        ),
      ),
      React.createElement(
        View,
        { style: styles.totalRow },
        React.createElement(Text, { style: styles.colDate }, "Total"),
        React.createElement(Text, { style: styles.colService }, `${items.length} record(s)`),
        React.createElement(Text, { style: styles.colGross }, formatPence(totalGross)),
        React.createElement(Text, { style: styles.colFee }, formatPence(totalFees)),
        React.createElement(Text, { style: styles.colShare }, formatPence(totalShare)),
        React.createElement(Text, { style: styles.colStatus }, ""),
      ),
      React.createElement(
        Text,
        { style: styles.footer },
        "These are downloadable records you can share with your accountant. Servyn Ltd does not provide accounting or tax advice.",
      ),
    ),
  );
}

export async function generateExportBuffer(input: GenerateExportInput): Promise<{
  buffer: Buffer;
  contentType: string;
}> {
  if (input.format === "csv") {
    const normalized = normalizeRowsForCsv(input.kind, input.rows);
    const csv = Papa.unparse(normalized);
    return {
      buffer: Buffer.from(csv, "utf-8"),
      contentType: "text/csv; charset=utf-8",
    };
  }

  const doc = buildExportDocument(input);
  const buffer = await renderToBuffer(doc);
  return {
    buffer,
    contentType: "application/pdf",
  };
}
