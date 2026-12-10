import "server-only";

import { createLogger } from "@servyn/observability";
import { inngest } from "@/inngest/client";

const logger = createLogger({ service: "web", module: "availability.invalidation" });

const DAY_MS = 86_400_000;
const HORIZON_DAYS = 90;

/** ISO date strings for the next 90 days (UTC), optionally filtered by weekday set. */
export function upcomingDates(weekdays?: readonly number[]): string[] {
  const filter = weekdays ? new Set(weekdays) : null;
  const dates: string[] = [];
  const start = new Date();
  start.setUTCHours(0, 0, 0, 0);
  for (let i = 0; i <= HORIZON_DAYS; i++) {
    const d = new Date(start.getTime() + i * DAY_MS);
    if (!filter || filter.has(d.getUTCDay())) dates.push(d.toISOString().slice(0, 10));
  }
  return dates;
}

/**
 * Emit `availability/changed` so cached slots are invalidated.
 * Never throws: a failed emit must not fail the user's save.
 */
export async function emitAvailabilityChanged(vendorId: string, dates: string[]): Promise<void> {
  if (dates.length === 0) return;
  try {
    await inngest.send({ name: "availability/changed", data: { vendorId, dates } });
  } catch (err) {
    logger.warn("failed to send availability/changed event", {
      vendorId,
      error: err instanceof Error ? err.message : String(err),
    });
  }
}
