import "server-only";
import { Redis } from "@upstash/redis";
import type { AnalyticsTab, AnalyticsRange } from "@servyn/domain-admin";

const ANALYTICS_TTL_SECONDS = 300; // 5 minutes (same as fee_config — AD-32)

let _redis: Redis | null | undefined;

function getRedis(): Redis | null {
  if (_redis !== undefined) return _redis;
  const url = process.env["UPSTASH_REDIS_REST_URL"]?.trim();
  const token = process.env["UPSTASH_REDIS_REST_TOKEN"]?.trim();
  if (!url || !token) {
    _redis = null;
    return null;
  }
  _redis = new Redis({ url, token });
  return _redis;
}

function cacheKey(tab: AnalyticsTab, range: AnalyticsRange, keySuffix?: string): string {
  return keySuffix ? `servyn:analytics:${tab}:${range}:${keySuffix}` : `servyn:analytics:${tab}:${range}`;
}

/**
 * Wraps an analytics fetcher with a 5-minute Upstash Redis cache.
 * Falls back to uncached execution when Redis is unavailable (local dev).
 */
export async function getCachedAnalytics<T>(
  tab: AnalyticsTab,
  range: AnalyticsRange,
  fetcher: () => Promise<T>,
  keySuffix?: string,
): Promise<T> {
  const redis = getRedis();
  const key = cacheKey(tab, range, keySuffix);

  if (redis) {
    try {
      const cached = await redis.get<T>(key);
      if (cached !== null && cached !== undefined) {
        return cached;
      }
    } catch {
      // Redis miss/error — fall through to fetcher
    }
  }

  const result = await fetcher();

  if (redis) {
    try {
      await redis.set(key, result, { ex: ANALYTICS_TTL_SECONDS });
    } catch {
      // non-fatal cache write failure
    }
  }

  return result;
}

/**
 * Invalidates all analytics cache keys across all ranges for a given tab,
 * or all tabs if no tab is specified.
 */
export async function invalidateAnalyticsCache(tab?: AnalyticsTab): Promise<void> {
  const redis = getRedis();
  if (!redis) return;

  const tabs: AnalyticsTab[] = tab
    ? [tab]
    : [
        "vendor_supply",
        "discovery",
        "booking_health",
        "trust",
        "repeat_usage",
        "commerce",
        "search_performance",
      ];
  const ranges: AnalyticsRange[] = [7, 30, 90];

  const keys = tabs.flatMap((t) =>
    ranges.flatMap((r) => [cacheKey(t, r), cacheKey(t, r, "posthog"), cacheKey(t, r, "gsc")]),
  );
  if (keys.length > 0) {
    try {
      await redis.del(...keys);
    } catch {
      // non-fatal
    }
  }
}
