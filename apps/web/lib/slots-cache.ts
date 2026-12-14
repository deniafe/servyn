import "server-only";
import { Redis } from "@upstash/redis";
import type { DbExecutor } from "@servyn/db";
import { createBookingRepository, computeFreeSlots, type DaySlots } from "@servyn/domain-booking";
import { createVendorRepository } from "@servyn/domain-catalog";
import { asVendorId } from "@servyn/core";
import { createLogger } from "@servyn/observability";
import { SlotsDtoSchema } from "@servyn/shared";

const logger = createLogger({ service: "web", module: "slots-cache" });

// ── Upstash client ────────────────────────────────────────────────────────────

let _redis: Redis | null | undefined;

function getRedis(): Redis | null {
  if (_redis !== undefined) return _redis;
  const url = process.env["UPSTASH_REDIS_REST_URL"]?.trim();
  const token = process.env["UPSTASH_REDIS_REST_TOKEN"]?.trim();
  if (!url || !token) {
    logger.debug("Upstash not configured — slot cache disabled; computing fresh every time");
    _redis = null;
    return null;
  }
  _redis = new Redis({ url, token });
  return _redis;
}

// ── Cache key helpers ─────────────────────────────────────────────────────────

const SLOT_TTL_SECONDS = 300; // 5 minutes

function slotKey(serviceId: string, date: string): string {
  return `slots:${serviceId}:${date}`;
}

function vendorServiceSetKey(vendorId: string): string {
  return `slots:vendor:${vendorId}:sids`;
}

export interface PreloadedServiceSlotConfig {
  id: string;
  vendorId: string;
  durationMinutes: number;
  leadTimeMinutes: number;
  bufferMinutes: number;
}

// ── Public API ────────────────────────────────────────────────────────────────

/**
 * Return free slots for a service over a date range.
 *
 * Cache strategy (per service-date key):
 *   HIT  → return cached DaySlots (batched via MGET + Zod-validated)
 *   MISS → computeFreeSlots, write to Upstash via pipeline with 5-min TTL, return result
 *
 * When Upstash is unavailable (local dev, env vars missing) the function
 * falls through and computes fresh on every call.
 */
export async function getSlots(
  db: DbExecutor,
  serviceId: string,
  fromDate: string,
  toDate: string,
  nowUtc: Date,
  preloadedService?: PreloadedServiceSlotConfig,
): Promise<DaySlots[]> {
  const redis = getRedis();

  // Resolve service config via repository unless already loaded by caller
  let serviceConfig: PreloadedServiceSlotConfig | null = preloadedService ?? null;
  if (!serviceConfig) {
    const svc = await createVendorRepository(db).findServiceById(serviceId);
    if (!svc) {
      return [];
    }
    serviceConfig = {
      id: svc.id,
      vendorId: svc.vendorId,
      durationMinutes: svc.durationMinutes,
      leadTimeMinutes: Math.max(svc.leadTimeMinutes, 24 * 60),
      bufferMinutes: svc.bufferMinutes,
    };
  }

  // Determine the effective date range (engine caps at 90 days)
  const rawFrom = new Date(`${fromDate}T00:00:00.000Z`);
  const rawTo = new Date(`${toDate}T00:00:00.000Z`);
  if (Number.isNaN(rawFrom.getTime()) || Number.isNaN(rawTo.getTime()) || rawFrom > rawTo) {
    return [];
  }
  const maxTo = new Date(rawFrom.getTime() + 89 * 24 * 60 * 60 * 1000);
  const effectiveTo = rawTo > maxTo ? maxTo : rawTo;

  // Build list of dates to fetch
  const dates: string[] = [];
  const cur = new Date(rawFrom);
  while (cur <= effectiveTo) {
    const y = cur.getUTCFullYear();
    const mo = String(cur.getUTCMonth() + 1).padStart(2, "0");
    const dy = String(cur.getUTCDate()).padStart(2, "0");
    dates.push(`${y}-${mo}-${dy}`);
    cur.setUTCDate(cur.getUTCDate() + 1);
  }

  if (dates.length === 0) {
    return [];
  }

  // ── Batched cache lookup (MGET) ───────────────────────────────────────────
  const cached = new Map<string, DaySlots>();
  const missDates: string[] = [];

  if (redis) {
    try {
      const keys = dates.map((d) => slotKey(serviceId, d));
      const hits = await redis.mget<unknown[]>(...keys);
      for (let i = 0; i < dates.length; i++) {
        const date = dates[i]!;
        const parsed = SlotsDtoSchema.safeParse(hits[i]);
        if (parsed.success && parsed.data.date === date) {
          cached.set(date, parsed.data);
        } else {
          missDates.push(date);
        }
      }
    } catch (err) {
      logger.warn("Upstash slot cache mget failed; falling back to compute", {
        serviceId,
        dateCount: dates.length,
        error: err instanceof Error ? err.message : String(err),
      });
      missDates.push(...dates);
    }
  } else {
    missDates.push(...dates);
  }

  if (missDates.length === 0) {
    return dates.map((d) => cached.get(d) ?? { date: d, slots: [] });
  }

  // ── Compute misses ────────────────────────────────────────────────────────
  const missFrom = missDates[0]!;
  const missTo = missDates[missDates.length - 1]!;
  const repo = createBookingRepository(db);

  const [rules, exceptions, activeBookings] = await Promise.all([
    repo.findAvailabilityRulesByVendorId(asVendorId(serviceConfig.vendorId)),
    repo.findAvailabilityExceptionsByVendorAndRange(
      asVendorId(serviceConfig.vendorId),
      new Date(`${missFrom}T00:00:00.000Z`),
      new Date(`${missTo}T23:59:59.999Z`),
    ),
    repo.findActiveBookingsByVendorAndRange(
      asVendorId(serviceConfig.vendorId),
      new Date(`${missFrom}T00:00:00.000Z`),
      new Date(`${missTo}T23:59:59.999Z`),
    ),
  ]);

  const computed = computeFreeSlots({
    vendorId: serviceConfig.vendorId,
    serviceId: serviceConfig.id,
    durationMinutes: serviceConfig.durationMinutes,
    leadTimeMinutes: Math.max(serviceConfig.leadTimeMinutes, 24 * 60),
    bufferMinutes: serviceConfig.bufferMinutes,
    rules,
    exceptions,
    existingBookings: activeBookings,
    fromDate: missFrom,
    toDate: missTo,
    nowUtc,
  });

  // ── Batched cache write (pipeline) ────────────────────────────────────────
  if (redis && computed.length > 0) {
    try {
      const pipeline = redis.pipeline();
      for (const daySlots of computed) {
        pipeline.set(slotKey(serviceId, daySlots.date), daySlots, {
          ex: SLOT_TTL_SECONDS,
        });
      }
      pipeline.sadd(vendorServiceSetKey(serviceConfig.vendorId), serviceId);
      await pipeline.exec();
    } catch (err) {
      logger.warn("Upstash slot cache pipeline set failed", {
        serviceId,
        count: computed.length,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }

  for (const daySlots of computed) {
    cached.set(daySlots.date, daySlots);
  }

  return dates.map((d) => cached.get(d) ?? { date: d, slots: [] });
}

/**
 * Invalidate all cached slot keys for a vendor's services on the given dates.
 *
 * Uses the vendor → serviceIds lookup SET stored in Redis.
 * If the set is missing (never populated), invalidation is a no-op —
 * the 5-minute TTL will expire naturally.
 */
export async function invalidateSlotsForVendor(
  vendorId: string,
  dates: string[],
): Promise<void> {
  const redis = getRedis();
  if (!redis || dates.length === 0) return;

  try {
    const serviceIds = await redis.smembers<string[]>(vendorServiceSetKey(vendorId));
    if (!serviceIds || serviceIds.length === 0) return;

    const keysToDelete: string[] = [];
    for (const sid of serviceIds) {
      for (const date of dates) {
        keysToDelete.push(slotKey(sid, date));
      }
    }

    if (keysToDelete.length > 0) {
      await redis.del(...keysToDelete);
    }
  } catch (err) {
    logger.warn("Upstash slot cache invalidation failed", {
      vendorId,
      dates,
      error: err instanceof Error ? err.message : String(err),
    });
  }
}
