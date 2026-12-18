"use client";

import * as React from "react";
import { useRouter, useSearchParams, usePathname } from "next/navigation";
import {
  BarChart2,
  Compass,
  CalendarCheck,
  ShieldCheck,
  RefreshCw,
  TrendingUp,
  ShoppingBag,
  Search,
  BookOpen,
  Download,
} from "lucide-react";
import { AnalyticsMetricCard } from "./AnalyticsMetricCard";
import { AnalyticsMetricDefinitionsSheet } from "./AnalyticsMetricDefinitionsSheet";
import { AnalyticsSearchConsolePlaceholder } from "./AnalyticsSearchConsolePlaceholder";
import { toast } from "@/lib/toast";
import type {
  AnalyticsTab,
  AnalyticsRange,
  VendorSupplyMetrics,
  BookingHealthMetrics,
  TrustMetrics,
  RepeatUsageMetrics,
  CommerceMetrics,
  DiscoveryMetrics,
} from "@servyn/domain-admin";
import type { SearchConsoleMetrics } from "@/lib/analytics-search-console";

export interface AdminAnalyticsData {
  tab: AnalyticsTab;
  range: AnalyticsRange;
  vendorSupply?: VendorSupplyMetrics;
  discovery?: DiscoveryMetrics;
  bookingHealth?: BookingHealthMetrics;
  trust?: TrustMetrics;
  repeatUsage?: RepeatUsageMetrics;
  commerce?: CommerceMetrics;
  searchConsole?: SearchConsoleMetrics | null;
}

interface TabConfig {
  id: AnalyticsTab;
  label: string;
  icon: React.ElementType;
}

const TABS: TabConfig[] = [
  { id: "vendor_supply", label: "Vendor Supply", icon: BarChart2 },
  { id: "discovery", label: "Discovery", icon: Compass },
  { id: "booking_health", label: "Booking Health", icon: CalendarCheck },
  { id: "trust", label: "Trust", icon: ShieldCheck },
  { id: "repeat_usage", label: "Repeat Usage", icon: TrendingUp },
  { id: "commerce", label: "Commerce", icon: ShoppingBag },
  { id: "search_performance", label: "Search Performance", icon: Search },
];

const RANGES: { label: string; value: AnalyticsRange }[] = [
  { label: "7 days", value: 7 },
  { label: "30 days", value: 30 },
  { label: "90 days", value: 90 },
];

interface Props {
  data: AdminAnalyticsData;
}

export function AdminAnalyticsDashboard({ data }: Props) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [defsOpen, setDefsOpen] = React.useState(false);
  const [isExporting, setIsExporting] = React.useState(false);

  function navigate(tab: AnalyticsTab, range: AnalyticsRange) {
    const params = new URLSearchParams(searchParams.toString());
    params.set("tab", tab);
    params.set("range", String(range));
    router.push(`${pathname}?${params.toString()}`);
  }

  async function handleExport() {
    if (data.tab === "search_performance") return;
    setIsExporting(true);
    try {
      const from = new Date(Date.now() - data.range * 86_400_000).toISOString().split("T")[0] ?? "";
      const to = new Date().toISOString().split("T")[0] ?? "";
      const url = `/api/v1/admin/analytics/export?tab=${data.tab}&from=${from}&to=${to}`;
      const resp = await fetch(url);
      if (!resp.ok) {
        const errBody = (await resp.json().catch(() => ({}))) as {
          error?: { message?: string };
        };
        toast.error(errBody.error?.message ?? "Failed to export analytics CSV.");
        return;
      }
      const blob = await resp.blob();
      const blobUrl = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = blobUrl;
      a.download = `servyn-analytics-${data.tab}-${from}-${to}.csv`;
      a.click();
      URL.revokeObjectURL(blobUrl);
    } catch {
      toast.error("Network error while exporting CSV.");
    } finally {
      setIsExporting(false);
    }
  }

  return (
    <div>
      {/* Page header */}
      <div className="mb-7">
        <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-gold-600">
          Admin console
        </p>
        <h1 className="mt-1 font-serif text-[clamp(1.6rem,2.5vw,2rem)] font-semibold leading-tight text-ink">
          Analytics
        </h1>
        <p className="mt-1 text-[13.5px] text-mut">
          MVP success metrics across vendor supply, discovery, bookings, trust, commerce, and SEO.
        </p>
      </div>

      {/* Controls row */}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        {/* Range selector */}
        <div className="flex items-center gap-1 rounded-full border border-line bg-surface p-1">
          {RANGES.map((r) => (
            <button
              key={r.value}
              type="button"
              onClick={() => navigate(data.tab, r.value)}
              className={`rounded-full px-3.5 py-1.5 text-[12.5px] font-medium transition-colors ${
                data.range === r.value
                  ? "bg-leaf-900 text-cream"
                  : "text-ink-2 hover:bg-surface-2 hover:text-ink"
              }`}
            >
              {r.label}
            </button>
          ))}
        </div>

        {/* Action buttons */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setDefsOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-full border border-line-2 bg-surface px-3.5 py-1.5 text-[12.5px] font-medium text-ink-2 hover:bg-surface-2 hover:text-ink"
          >
            <BookOpen className="size-3.5" />
            Metric definitions
          </button>
          <button
            type="button"
            onClick={handleExport}
            disabled={isExporting || data.tab === "search_performance"}
            title={
              data.tab === "search_performance"
                ? "Export Search Performance directly from Google Search Console"
                : undefined
            }
            className="inline-flex items-center gap-1.5 rounded-full border border-line-2 bg-surface px-3.5 py-1.5 text-[12.5px] font-medium text-ink-2 hover:bg-surface-2 hover:text-ink disabled:opacity-50"
          >
            {isExporting ? (
              <RefreshCw className="size-3.5 animate-spin" />
            ) : (
              <Download className="size-3.5" />
            )}
            Export CSV
          </button>
        </div>
      </div>

      {/* Tab bar */}
      <div
        role="tablist"
        aria-label="Analytics sections"
        className="mb-6 flex flex-wrap gap-1 rounded-lg border border-line bg-surface-2 p-1"
      >
        {TABS.map((t) => {
          const Icon = t.icon;
          const isActive = data.tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => navigate(t.id, data.range)}
              className={`flex items-center gap-1.5 rounded-md px-3 py-2 text-[12.5px] font-medium transition-colors ${
                isActive
                  ? "bg-surface text-ink shadow-soft"
                  : "text-mut hover:bg-surface hover:text-ink-2"
              }`}
            >
              <Icon className="size-3.5 shrink-0" aria-hidden />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* Tab content */}
      <div className="min-h-48">
        {data.tab === "vendor_supply" && data.vendorSupply && (
          <VendorSupplyTab m={data.vendorSupply} />
        )}
        {data.tab === "discovery" && data.discovery && (
          <DiscoveryTab m={data.discovery} />
        )}
        {data.tab === "booking_health" && data.bookingHealth && (
          <BookingHealthTab m={data.bookingHealth} />
        )}
        {data.tab === "trust" && data.trust && (
          <TrustTab m={data.trust} />
        )}
        {data.tab === "repeat_usage" && data.repeatUsage && (
          <RepeatUsageTab m={data.repeatUsage} />
        )}
        {data.tab === "commerce" && data.commerce && (
          <CommerceTab m={data.commerce} />
        )}
        {data.tab === "search_performance" && (
          <SearchPerformanceTab data={data.searchConsole ?? null} />
        )}
      </div>

      {/* Metric definitions sheet */}
      <AnalyticsMetricDefinitionsSheet
        tab={data.tab}
        open={defsOpen}
        onClose={() => setDefsOpen(false)}
      />
    </div>
  );
}

// ── Tab content components ────────────────────────────────────────────────────

function VendorSupplyTab({ m }: { m: VendorSupplyMetrics }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      <AnalyticsMetricCard label="Onboarded vendors" value={m.totalVendors} />
      <AnalyticsMetricCard label="Active vendors" value={m.activeVendors} subtext="With ≥1 active service" />
      <AnalyticsMetricCard label="Profile completion" value={m.profileCompletionRate} suffix="%" subtext="Bio, photo & service area set" />
      <AnalyticsMetricCard label="Category coverage" value={m.categoryCoverage} subtext="Categories with ≥1 active vendor" />
      <AnalyticsMetricCard label="Pending verifications" value={m.pendingVerifications} subtext="Awaiting admin review" />
      <AnalyticsMetricCard label="Suspended vendors" value={m.suspendedVendors} />
    </div>
  );
}

function DiscoveryTab({ m }: { m: DiscoveryMetrics }) {
  const isPostHogMissing = m.searchEvents === null;
  const posthogSource = isPostHogMissing ? "PostHog" : undefined;

  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      <AnalyticsMetricCard
        label="Search events"
        value={m.searchEvents}
        subtext="search_submitted events"
        unconfiguredSource={posthogSource}
      />
      <AnalyticsMetricCard
        label="Category page visits"
        value={m.categoryPageVisits}
        subtext="category_page_viewed events"
        unconfiguredSource={posthogSource}
      />
      <AnalyticsMetricCard
        label="Vendor profile views"
        value={m.vendorProfileViews}
        subtext="vendor_profile_viewed events"
        unconfiguredSource={posthogSource}
      />
      <AnalyticsMetricCard
        label="AI Match sessions"
        value={m.aiMatchSessions}
        subtext="ai_match_query_submitted events"
        unconfiguredSource={posthogSource}
      />
      <AnalyticsMetricCard
        label="AI Match consent rate"
        value={m.aiMatchConsentRate}
        suffix="%"
        subtext="Consent granted / page viewed"
        unconfiguredSource={posthogSource}
      />
      <AnalyticsMetricCard
        label="Search-to-booking conversion"
        value={m.searchToBookingConversionApprox}
        suffix="%"
        subtext="Bookings / search events in period"
        unconfiguredSource={posthogSource}
      />
    </div>
  );
}

function BookingHealthTab({ m }: { m: BookingHealthMetrics }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      <AnalyticsMetricCard label="Total bookings" value={m.totalBookings} />
      <AnalyticsMetricCard label="Completion rate" value={m.completionRate} suffix="%" />
      <AnalyticsMetricCard label="Customer cancellation rate" value={m.customerCancellationRate} suffix="%" />
      <AnalyticsMetricCard label="Vendor cancellation rate" value={m.vendorCancellationRate} suffix="%" />
      <AnalyticsMetricCard label="No-show rate" value={m.noShowRate} suffix="%" />
      <AnalyticsMetricCard
        label="Median vendor response time"
        value={m.avgResponseTimeMinutes !== null ? Math.round(m.avgResponseTimeMinutes) : null}
        suffix=" min"
        subtext="Median requested → accepted"
      />
      <AnalyticsMetricCard label="Chat engagement rate" value={m.chatEngagementRate} suffix="%" subtext="Completed bookings with chat" />
    </div>
  );
}

function TrustTab({ m }: { m: TrustMetrics }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      <AnalyticsMetricCard label="Review submission rate" value={m.reviewSubmissionRate} suffix="%" />
      <AnalyticsMetricCard label="Average rating" value={m.avgRating.toFixed(2)} subtext="From published reviews in period" />
      <AnalyticsMetricCard label="Complaints filed" value={m.complaintsOpenedInPeriod} />
      <AnalyticsMetricCard
        label="Dispute resolution time"
        value={m.avgDisputeResolutionHours !== null ? Math.round(m.avgDisputeResolutionHours) : null}
        suffix=" hrs"
        subtext="Median opened → resolved"
      />
      <AnalyticsMetricCard
        label="Disputes (customer favour)"
        value={m.disputesResolvedCustomer}
        subtext="resolved_customer state"
      />
      <AnalyticsMetricCard
        label="Disputes (vendor favour)"
        value={m.disputesResolvedVendor}
        subtext="resolved_vendor state"
      />
      <AnalyticsMetricCard label="Open safety reports" value={m.openSafetyReports} subtext="Childcare & safeguarding" />
    </div>
  );
}

function RepeatUsageTab({ m }: { m: RepeatUsageMetrics }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      <AnalyticsMetricCard label="Favourites created" value={m.favouritesCreated} />
      <AnalyticsMetricCard label="Repeat booking customers" value={m.repeatBookingCustomers} subtext="≥2 bookings in period" />
      <AnalyticsMetricCard label="Returning customers" value={m.returningCustomers} subtext="With a prior booking outside period" />
      <AnalyticsMetricCard label="Vendor-as-customer" value={m.vendorAsCustomerActivity} subtext="Vendors who also booked as a customer" />
    </div>
  );
}

function CommerceTab({ m }: { m: CommerceMetrics }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      <AnalyticsMetricCard label="Active product listings" value={m.activeProductListings} />
      <AnalyticsMetricCard label="Orders placed" value={m.ordersPlaced} />
      <AnalyticsMetricCard label="Bulk enquiries" value={m.bulkEnquiries} />
      <AnalyticsMetricCard label="Order fulfilment rate" value={m.orderFulfilmentRate} suffix="%" subtext="Delivered / completed" />
      <AnalyticsMetricCard label="Repeat purchase customers" value={m.repeatPurchaseCustomers} subtext="≥2 orders in period" />
    </div>
  );
}

function SearchPerformanceTab({ data }: { data: SearchConsoleMetrics | null }) {
  if (!data) {
    return <AnalyticsSearchConsolePlaceholder />;
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <AnalyticsMetricCard
          label="Indexed pages"
          value={data.indexedPages}
          subtext="Requires Index Status API"
        />
        <AnalyticsMetricCard
          label="Impressions"
          value={data.impressions}
          subtext="Total search impressions in period"
        />
        <AnalyticsMetricCard
          label="Clicks"
          value={data.clicks}
          subtext="Total clicks from search results"
        />
        <AnalyticsMetricCard
          label="Average CTR"
          value={data.ctr.toFixed(2)}
          suffix="%"
          subtext="Clicks / impressions"
        />
        <AnalyticsMetricCard
          label="Average position"
          value={data.avgPosition.toFixed(1)}
          subtext="Mean ranking position"
        />
      </div>

      {/* Top queries table */}
      {data.topQueries.length > 0 && (
        <div>
          <p className="mb-3 text-[12px] font-semibold uppercase tracking-[0.1em] text-mut">
            Top queries
          </p>
          <div className="overflow-hidden rounded-lg border border-line bg-surface">
            <table className="w-full text-[12.5px]">
              <thead>
                <tr className="border-b border-line bg-surface-2">
                  <th className="px-4 py-2.5 text-left font-semibold text-mut">Query</th>
                  <th className="px-4 py-2.5 text-right font-semibold text-mut tabular-nums">
                    Impressions
                  </th>
                  <th className="px-4 py-2.5 text-right font-semibold text-mut tabular-nums">
                    Clicks
                  </th>
                  <th className="px-4 py-2.5 text-right font-semibold text-mut tabular-nums">
                    CTR
                  </th>
                  <th className="px-4 py-2.5 text-right font-semibold text-mut tabular-nums">
                    Position
                  </th>
                </tr>
              </thead>
              <tbody>
                {data.topQueries.map((row, i) => (
                  <tr
                    key={i}
                    className="border-b border-line last:border-0 hover:bg-surface-2"
                  >
                    <td className="px-4 py-2.5 text-ink">{row.query}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums text-ink-2">
                      {row.impressions.toLocaleString("en-GB")}
                    </td>
                    <td className="px-4 py-2.5 text-right tabular-nums text-ink-2">
                      {row.clicks.toLocaleString("en-GB")}
                    </td>
                    <td className="px-4 py-2.5 text-right tabular-nums text-ink-2">
                      {row.ctr.toFixed(2)}%
                    </td>
                    <td className="px-4 py-2.5 text-right tabular-nums text-ink-2">
                      {row.position.toFixed(1)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
