import "server-only";
import { Suspense } from "react";
import type { Metadata } from "next";
import { requireAdminPermission } from "@/lib/auth";
import { AdminForbiddenCard } from "@/components/admin/AdminForbiddenCard";
import { getDb } from "@servyn/db";
import {
  getAnalyticsMetrics,
  isAnalyticsRange,
  isAnalyticsTab,
} from "@servyn/domain-admin";
import type { AnalyticsTab, AnalyticsRange } from "@servyn/domain-admin";
import { getCachedAnalytics } from "@/lib/analytics-cache";
import { fetchPostHogMetrics } from "@/lib/analytics-posthog";
import { fetchSearchConsoleMetrics } from "@/lib/analytics-search-console";
import {
  AdminAnalyticsDashboard,
  type AdminAnalyticsData,
} from "@/components/admin/analytics/AdminAnalyticsDashboard";

export const metadata: Metadata = {
  title: "Analytics — Servyn Admin",
  robots: { index: false, follow: false },
};

function parseTab(raw: string | undefined): AnalyticsTab {
  return isAnalyticsTab(raw) ? raw : "vendor_supply";
}

function parseRange(raw: string | undefined): AnalyticsRange {
  const n = Number(raw);
  return isAnalyticsRange(n) ? n : 30;
}

interface PageProps {
  searchParams: Promise<{ tab?: string; range?: string }>;
}

async function AnalyticsContent({ searchParams }: PageProps) {
  const gate = await requireAdminPermission("admin.analytics.read");
  if (!gate.allowed) return <AdminForbiddenCard />;

  const { tab: rawTab, range: rawRange } = await searchParams;
  const tab = parseTab(rawTab);
  const range = parseRange(rawRange);

  const db = getDb();

  const analyticsData: AdminAnalyticsData = {
    tab,
    range,
  };

  if (tab === "search_performance") {
    const gscMetrics = await getCachedAnalytics(
      "search_performance",
      range,
      () => fetchSearchConsoleMetrics(range),
      "gsc",
    );
    analyticsData.searchConsole = gscMetrics ?? null;
  } else if (tab === "discovery") {
    const [dbResult, posthogMetrics] = await Promise.all([
      getCachedAnalytics("discovery", range, () =>
        getAnalyticsMetrics("discovery", range, db),
      ),
      getCachedAnalytics(
        "discovery",
        range,
        () => fetchPostHogMetrics("discovery", range),
        "posthog",
      ),
    ]);

    if (dbResult.tab === "discovery") {
      const bookingsInPeriod = dbResult.data.bookingsInPeriod;
      const searchEvents = posthogMetrics?.searchEvents ?? null;
      const searchToBookingConversionApprox =
        searchEvents !== null && searchEvents > 0
          ? Math.round((bookingsInPeriod / searchEvents) * 1000) / 10
          : null;

      analyticsData.discovery = {
        bookingsInPeriod,
        searchToBookingConversionApprox,
        searchEvents,
        categoryPageVisits: posthogMetrics?.categoryPageVisits ?? null,
        vendorProfileViews: posthogMetrics?.vendorProfileViews ?? null,
        aiMatchSessions: posthogMetrics?.aiMatchSessions ?? null,
        aiMatchConsentRate: posthogMetrics?.aiMatchConsentRate ?? null,
      };
    }
  } else {
    const dbResult = await getCachedAnalytics(tab, range, () =>
      getAnalyticsMetrics(tab, range, db),
    );
    if (dbResult.tab === "vendor_supply") {
      analyticsData.vendorSupply = dbResult.data;
    } else if (dbResult.tab === "booking_health") {
      analyticsData.bookingHealth = dbResult.data;
    } else if (dbResult.tab === "trust") {
      analyticsData.trust = dbResult.data;
    } else if (dbResult.tab === "repeat_usage") {
      analyticsData.repeatUsage = dbResult.data;
    } else if (dbResult.tab === "commerce") {
      analyticsData.commerce = dbResult.data;
    }
  }

  return <AdminAnalyticsDashboard data={analyticsData} />;
}

export default function AdminAnalyticsPage(props: PageProps) {
  return (
    <Suspense
      fallback={
        <div className="space-y-4">
          <div className="h-8 w-48 animate-pulse rounded-md bg-surface" />
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="h-28 animate-pulse rounded-lg bg-surface" />
            ))}
          </div>
        </div>
      }
    >
      <AnalyticsContent searchParams={props.searchParams} />
    </Suspense>
  );
}
