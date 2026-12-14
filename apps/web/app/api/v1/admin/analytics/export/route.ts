import "server-only";
import { NextRequest, NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/admin-auth";
import { fetchPostHogMetrics } from "@/lib/analytics-posthog";
import { getDb } from "@servyn/db";
import { getAnalyticsMetrics, isAnalyticsTab } from "@servyn/domain-admin";
import type { AnalyticsRange } from "@servyn/domain-admin";
import { createLogger } from "@servyn/observability";

const logger = createLogger({ service: "web", module: "admin-analytics-export" });
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function isValidIsoDate(raw: string): boolean {
  if (!DATE_RE.test(raw)) return false;
  const parsed = Date.parse(`${raw}T00:00:00.000Z`);
  return !Number.isNaN(parsed);
}

type CsvRow = Record<string, string | number | null>;

function escapeCell(v: string | number | null): string {
  if (v === null || v === undefined) return "";
  const s = String(v);
  if (s.includes(",") || s.includes('"') || s.includes("\n")) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function toCsv(rows: CsvRow[]): string {
  if (rows.length === 0) return "";
  const headers = Object.keys(rows[0] ?? {});
  const lines = [
    headers.join(","),
    ...rows.map((row) => headers.map((h) => escapeCell(row[h] ?? null)).join(",")),
  ];
  return lines.join("\r\n");
}

export async function GET(req: NextRequest): Promise<NextResponse> {
  const gate = await requireAdminApi("admin.analytics.read");
  if (!gate.ok) return gate.response;

  const { searchParams } = req.nextUrl;
  const rawTab = searchParams.get("tab") ?? "vendor_supply";
  const rawFrom = searchParams.get("from");
  const rawTo = searchParams.get("to");

  if (!isAnalyticsTab(rawTab)) {
    return NextResponse.json({ ok: false, error: { code: "INVALID_TAB" } }, { status: 400 });
  }

  if ((rawFrom !== null && !isValidIsoDate(rawFrom)) || (rawTo !== null && !isValidIsoDate(rawTo))) {
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: "INVALID_DATE_RANGE",
          message: "from and to must be valid YYYY-MM-DD dates.",
        },
      },
      { status: 400 },
    );
  }

  const tab = rawTab;

  // Determine range from validated from/to dates (default 30 days)
  let range: AnalyticsRange = 30;
  if (rawFrom) {
    const endMs = rawTo ? Date.parse(`${rawTo}T00:00:00.000Z`) : Date.now();
    const diffMs = Math.max(0, endMs - Date.parse(`${rawFrom}T00:00:00.000Z`));
    const diffDays = Math.round(diffMs / 86_400_000);
    if (diffDays <= 7) range = 7;
    else if (diffDays <= 30) range = 30;
    else range = 90;
  }

  if (tab === "search_performance") {
    return NextResponse.json(
      { ok: false, error: { code: "UNSUPPORTED", message: "Search Performance data exports via Google Search Console directly." } },
      { status: 400 },
    );
  }

  try {
    const db = getDb();
    const result = await getAnalyticsMetrics(tab, range, db);

    let rows: CsvRow[] = [];

    if (result.tab === "vendor_supply" && result.data) {
      rows = [
        { metric: "Total onboarded vendors", value: result.data.totalVendors },
        { metric: "Active vendors", value: result.data.activeVendors },
        { metric: "Profile completion rate (%)", value: result.data.profileCompletionRate },
        { metric: "Category coverage", value: result.data.categoryCoverage },
        { metric: "Pending verifications", value: result.data.pendingVerifications },
        { metric: "Suspended vendors", value: result.data.suspendedVendors },
      ];
    } else if (result.tab === "booking_health" && result.data) {
      rows = [
        { metric: "Total bookings", value: result.data.totalBookings },
        { metric: "Completion rate (%)", value: result.data.completionRate },
        { metric: "Customer cancellation rate (%)", value: result.data.customerCancellationRate },
        { metric: "Vendor cancellation rate (%)", value: result.data.vendorCancellationRate },
        { metric: "No-show rate (%)", value: result.data.noShowRate },
        { metric: "Avg vendor response time (min)", value: result.data.avgResponseTimeMinutes },
        { metric: "Chat engagement rate (%)", value: result.data.chatEngagementRate },
      ];
    } else if (result.tab === "trust" && result.data) {
      rows = [
        { metric: "Review submission rate (%)", value: result.data.reviewSubmissionRate },
        { metric: "Average rating", value: result.data.avgRating },
        { metric: "Complaints filed", value: result.data.complaintsOpenedInPeriod },
        { metric: "Avg dispute resolution (hrs)", value: result.data.avgDisputeResolutionHours },
        { metric: "Disputes resolved (customer favour)", value: result.data.disputesResolvedCustomer },
        { metric: "Disputes resolved (vendor favour)", value: result.data.disputesResolvedVendor },
        { metric: "Open safety reports", value: result.data.openSafetyReports },
      ];
    } else if (result.tab === "repeat_usage" && result.data) {
      rows = [
        { metric: "Favourites created", value: result.data.favouritesCreated },
        { metric: "Repeat booking customers", value: result.data.repeatBookingCustomers },
        { metric: "Returning customers", value: result.data.returningCustomers },
        { metric: "Vendor-as-customer activity", value: result.data.vendorAsCustomerActivity },
      ];
    } else if (result.tab === "commerce" && result.data) {
      rows = [
        { metric: "Active product listings", value: result.data.activeProductListings },
        { metric: "Orders placed", value: result.data.ordersPlaced },
        { metric: "Bulk enquiries", value: result.data.bulkEnquiries },
        { metric: "Order fulfilment rate (%)", value: result.data.orderFulfilmentRate },
        { metric: "Repeat purchase customers", value: result.data.repeatPurchaseCustomers },
      ];
    } else if (result.tab === "discovery" && result.data) {
      const posthog = await fetchPostHogMetrics("discovery", range);
      const bookingsInPeriod = result.data.bookingsInPeriod;
      const conversion =
        posthog && posthog.searchEvents > 0
          ? Math.round((bookingsInPeriod / posthog.searchEvents) * 1000) / 10
          : null;
      rows = [
        { metric: "Search events", value: posthog?.searchEvents ?? null },
        { metric: "Category page visits", value: posthog?.categoryPageVisits ?? null },
        { metric: "Vendor profile views", value: posthog?.vendorProfileViews ?? null },
        { metric: "AI Match sessions", value: posthog?.aiMatchSessions ?? null },
        { metric: "AI Match consent rate (%)", value: posthog?.aiMatchConsentRate ?? null },
        { metric: "Bookings in period", value: bookingsInPeriod },
        { metric: "Search-to-booking conversion (%)", value: conversion },
      ];
    }

    const from = rawFrom ?? new Date(Date.now() - range * 86_400_000).toISOString().split("T")[0] ?? "";
    const to = rawTo ?? new Date().toISOString().split("T")[0] ?? "";

    // Prepend metadata
    const metaRows: CsvRow[] = [
      { metric: "Report", value: tab.replace(/_/g, " ") },
      { metric: "Date range", value: `${from} to ${to}` },
      { metric: "Generated at", value: new Date().toISOString() },
      { metric: "", value: "" },
    ];

    const csv = toCsv([...metaRows, ...rows]);

    const filename = `servyn-analytics-${tab}-${from}-${to}.csv`;
    return new NextResponse(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    logger.error("analytics_export_failed", {
      tab,
      range,
      error: err instanceof Error ? err.message : String(err),
    });
    return NextResponse.json(
      { ok: false, error: { code: "EXPORT_FAILED", message: "Failed to generate analytics export." } },
      { status: 500 },
    );
  }
}
