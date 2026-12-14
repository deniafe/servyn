import "server-only";
import { z } from "zod";
import type { AnalyticsTab, AnalyticsRange } from "@servyn/domain-admin";

export interface PostHogDiscoveryMetrics {
  searchEvents: number;
  categoryPageVisits: number;
  vendorProfileViews: number;
  aiMatchSessions: number;
  aiMatchConsentRate: number; // 0–100
}

const PostHogEventsQueryResponseSchema = z.object({
  results: z.array(z.array(z.unknown())).optional(),
});

function getConfig(): { host: string; apiKey: string; projectId: string } | null {
  const apiKey = process.env["POSTHOG_PERSONAL_API_KEY"]?.trim();
  const projectId = process.env["POSTHOG_PROJECT_ID"]?.trim();
  const host =
    process.env["NEXT_PUBLIC_POSTHOG_HOST"]?.trim() ?? "https://eu.i.posthog.com";
  if (!apiKey || !projectId) return null;
  return { host, apiKey, projectId };
}

async function queryCount(
  host: string,
  apiKey: string,
  projectId: string,
  eventName: string,
  daysAgo: number,
): Promise<number> {
  const after = new Date(Date.now() - daysAgo * 86_400_000).toISOString().split("T")[0];
  const body = {
    query: {
      kind: "EventsQuery",
      event: eventName,
      after,
      select: ["count()"],
      limit: 1,
    },
  };

  const resp = await fetch(`${host}/api/projects/${projectId}/query`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify(body),
    next: { revalidate: 300 },
  });

  if (!resp.ok) {
    throw new Error(`PostHog query failed: ${resp.status}`);
  }

  const parsed = PostHogEventsQueryResponseSchema.safeParse(await resp.json());
  if (!parsed.success) {
    throw new Error("PostHog query returned unexpected shape");
  }

  const rawVal = parsed.data.results?.[0]?.[0];
  if (typeof rawVal === "number" && Number.isFinite(rawVal)) return rawVal;
  if (typeof rawVal === "string" && rawVal.trim() !== "") {
    const n = Number(rawVal);
    if (Number.isFinite(n)) return n;
  }
  return 0;
}

/**
 * Fetches PostHog behavioural metrics for the Discovery tab.
 * Returns `null` when PostHog env vars are not configured.
 */
export async function fetchPostHogMetrics(
  tab: AnalyticsTab,
  range: AnalyticsRange,
): Promise<PostHogDiscoveryMetrics | null> {
  if (tab !== "discovery") return null;

  const config = getConfig();
  if (!config) return null;

  const { host, apiKey, projectId } = config;

  try {
    const [
      searchEvents,
      categoryPageVisits,
      vendorProfileViews,
      aiMatchSessions,
      aiMatchConsentGranted,
      aiMatchPageViewed,
    ] = await Promise.all([
      queryCount(host, apiKey, projectId, "search_submitted", range),
      queryCount(host, apiKey, projectId, "category_page_viewed", range),
      queryCount(host, apiKey, projectId, "vendor_profile_viewed", range),
      queryCount(host, apiKey, projectId, "ai_match_query_submitted", range),
      queryCount(host, apiKey, projectId, "ai_match_consent_granted", range),
      queryCount(host, apiKey, projectId, "ai_match_page_viewed", range),
    ]);

    const aiMatchConsentRate =
      aiMatchPageViewed > 0
        ? Math.round((aiMatchConsentGranted / aiMatchPageViewed) * 100)
        : 0;

    return {
      searchEvents,
      categoryPageVisits,
      vendorProfileViews,
      aiMatchSessions,
      aiMatchConsentRate,
    };
  } catch {
    return null;
  }
}
