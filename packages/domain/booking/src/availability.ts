import "server-only";
// ── Types ─────────────────────────────────────────────────────────────────────

export interface TimeWindow {
  start: string; // "HH:MM"
  end: string; // "HH:MM"
}

export interface DaySlots {
  /** ISO date "YYYY-MM-DD" */
  date: string;
  /** ISO datetime strings in UTC: "YYYY-MM-DDTHH:MM:00.000Z" */
  slots: string[];
}

/** Structural subset of AvailabilityRuleRow / AvailabilityRule domain type. */
interface AvailabilityRuleInput {
  weekday: number;
  start: string;
  end: string;
  effectiveFrom?: Date | string | null;
  effectiveTo?: Date | string | null;
}

/** Structural subset of AvailabilityExceptionRow / AvailabilityException domain type. */
interface AvailabilityExceptionInput {
  date: Date | string;
  kind: string;
  start?: string | null;
  end?: string | null;
}

export interface AvailabilityInput {
  vendorId: string;
  serviceId: string;
  durationMinutes: number;
  /** Minimum notice required before a slot can be booked (minutes). */
  leadTimeMinutes: number;
  /** Dead-time gap added after each slot before the next can start (minutes). */
  bufferMinutes: number;
  rules: AvailabilityRuleInput[];
  exceptions: AvailabilityExceptionInput[];
  existingBookings: Array<{
    scheduledAt: Date;
    durationMinutes: number;
    status: string;
  }>;
  /** ISO date "YYYY-MM-DD", inclusive start of range. */
  fromDate: string;
  /** ISO date "YYYY-MM-DD", inclusive end of range. */
  toDate: string;
  /** Injected so the function is fully testable without real clock. */
  nowUtc: Date;
}

// ── Max range guard ───────────────────────────────────────────────────────────

const MAX_DAYS = 90;

// ── HH:MM helpers ─────────────────────────────────────────────────────────────

/**
 * Parse "HH:MM" (or "HH:MM:SS") into total minutes from midnight.
 * Returns 0 on any malformed input rather than throwing.
 */
function parseMinutes(hhmm: string): number {
  const parts = hhmm.split(":");
  const h = parseInt(parts[0] ?? "0", 10);
  const m = parseInt(parts[1] ?? "0", 10);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return 0;
  return h * 60 + m;
}

/**
 * Convert minutes-from-midnight + an ISO date string into a UTC Date.
 * Treats the time as local-agnostic (minutes from midnight of that calendar date in UTC).
 */
function minutesToUtcDate(isoDate: string, minutesFromMidnight: number): Date {
  const [year, month, day] = isoDate.split("-").map(Number);
  return new Date(
    Date.UTC(year ?? 0, (month ?? 1) - 1, day ?? 1, 0, minutesFromMidnight, 0, 0),
  );
}

/** Format a Date as "YYYY-MM-DDTHH:MM:00.000Z". */
function toSlotIso(d: Date): string {
  const y = d.getUTCFullYear();
  const mo = String(d.getUTCMonth() + 1).padStart(2, "0");
  const dy = String(d.getUTCDate()).padStart(2, "0");
  const h = String(d.getUTCHours()).padStart(2, "0");
  const mi = String(d.getUTCMinutes()).padStart(2, "0");
  return `${y}-${mo}-${dy}T${h}:${mi}:00.000Z`;
}

/** Enumerate ISO date strings from fromDate to toDate (inclusive), capped at MAX_DAYS. */
function enumerateDates(fromDate: string, toDate: string): string[] {
  const start = new Date(`${fromDate}T00:00:00.000Z`);
  const end = new Date(`${toDate}T00:00:00.000Z`);
  const dates: string[] = [];
  const current = new Date(start);
  let count = 0;
  while (current <= end && count < MAX_DAYS) {
    const y = current.getUTCFullYear();
    const mo = String(current.getUTCMonth() + 1).padStart(2, "0");
    const dy = String(current.getUTCDate()).padStart(2, "0");
    dates.push(`${y}-${mo}-${dy}`);
    current.setUTCDate(current.getUTCDate() + 1);
    count++;
  }
  return dates;
}

/** Check whether two half-open intervals [aStart, aEnd) and [bStart, bEnd) overlap. */
function overlaps(aStart: number, aEnd: number, bStart: number, bEnd: number): boolean {
  return aStart < bEnd && bStart < aEnd;
}

// ── Statuses that occupy time (must be subtracted from free windows) ──────────

const OCCUPYING_STATUSES = new Set([
  "requested",
  "accepted",
  "confirmed",
  "in_progress",
  "vendor_complete",
]);

// ── Main export ───────────────────────────────────────────────────────────────

/**
 * Compute the free bookable time slots for a service over a date range.
 *
 * Pure function: no I/O, no side effects. Deterministic given the same input.
 * The cache layer in `apps/web/lib/slots-cache.ts` wraps this.
 *
 * Algorithm per date D:
 *   1. Apply AvailabilityRules (weekday match + effective range) → time windows.
 *   2. Apply AvailabilityExceptions (unavailable → clear windows;
 *      available_override → replace/add windows).
 *   3. Drop any slot whose proposed start time is earlier than
 *      nowUtc + max(0, leadTimeMinutes).
 *   4. Partition each window into slots of (durationMinutes + bufferMinutes).
 *   5. Subtract existing active bookings (plus trailing bufferMinutes) that overlap each slot.
 */
export function computeFreeSlots(input: AvailabilityInput): DaySlots[] {
  const duration = input.durationMinutes > 0 ? input.durationMinutes : 30;
  const buffer = Math.max(0, input.bufferMinutes);
  const slotStep = duration + buffer;
  const leadMs = Math.max(0, input.leadTimeMinutes) * 60 * 1000;
  // Even when leadTimeMinutes === 0, slots earlier than nowUtc are in the past and cannot be booked.
  const earliestMs = input.nowUtc.getTime() + leadMs;

  // Guard: validate dates & clamp toDate to fromDate + (MAX_DAYS - 1) days
  const rawFrom = new Date(`${input.fromDate}T00:00:00.000Z`);
  const rawTo = new Date(`${input.toDate}T00:00:00.000Z`);
  if (Number.isNaN(rawFrom.getTime()) || Number.isNaN(rawTo.getTime()) || rawFrom > rawTo) {
    return [];
  }

  const maxTo = new Date(rawFrom.getTime() + (MAX_DAYS - 1) * 24 * 60 * 60 * 1000);
  const effectiveTo = rawTo > maxTo ? maxTo : rawTo;
  const effectiveToDate = effectiveTo.toISOString().slice(0, 10);

  const dates = enumerateDates(input.fromDate, effectiveToDate);

  return dates.map((isoDate): DaySlots => {
    const dateObj = new Date(`${isoDate}T00:00:00.000Z`);
    const weekday = dateObj.getUTCDay(); // 0=Sun … 6=Sat

    // ── Step 1: Rules → time windows ────────────────────────────────────────
    type Window = { startMin: number; endMin: number };

    const ruleWindows: Window[] = input.rules
      .filter((r) => {
        if (r.weekday !== weekday) return false;
        if (r.effectiveFrom) {
          const fromStr = new Date(r.effectiveFrom).toISOString().slice(0, 10);
          if (fromStr > isoDate) return false;
        }
        if (r.effectiveTo) {
          const toStr = new Date(r.effectiveTo).toISOString().slice(0, 10);
          if (toStr < isoDate) return false;
        }
        return true;
      })
      .map((r) => ({
        startMin: parseMinutes(r.start),
        endMin: parseMinutes(r.end),
      }))
      .filter((w) => w.endMin > w.startMin); // drop zero-length windows

    // ── Step 2: Exceptions override ─────────────────────────────────────────
    const dateExceptions = input.exceptions.filter((ex) => {
      const exDate = new Date(ex.date);
      return (
        exDate.getUTCFullYear() === dateObj.getUTCFullYear() &&
        exDate.getUTCMonth() === dateObj.getUTCMonth() &&
        exDate.getUTCDate() === dateObj.getUTCDate()
      );
    });

    let windows: Window[] = ruleWindows;

    // Explicit precedence: any "unavailable" exception blanks the entire day.
    if (dateExceptions.some((ex) => ex.kind === "unavailable")) {
      windows = [];
    } else {
      const overrideWindows: Window[] = [];
      for (const ex of dateExceptions) {
        if (ex.kind !== "available_override") continue;
        const startMin = ex.start ? parseMinutes(ex.start) : 0;
        const endMin = ex.end ? parseMinutes(ex.end) : 23 * 60 + 59;
        if (endMin > startMin) {
          overrideWindows.push({ startMin, endMin });
        }
      }
      if (overrideWindows.length > 0) {
        windows = overrideWindows;
      }
    }

    if (windows.length === 0) {
      return { date: isoDate, slots: [] };
    }

    // ── Build occupied intervals from active bookings on this date ───────────
    const occupied: Array<{ startMin: number; endMin: number }> = [];
    for (const bk of input.existingBookings) {
      if (!OCCUPYING_STATUSES.has(bk.status)) continue;
      const bkDate = new Date(bk.scheduledAt);
      if (
        bkDate.getUTCFullYear() !== dateObj.getUTCFullYear() ||
        bkDate.getUTCMonth() !== dateObj.getUTCMonth() ||
        bkDate.getUTCDate() !== dateObj.getUTCDate()
      ) {
        continue;
      }
      const bkStartMin = bkDate.getUTCHours() * 60 + bkDate.getUTCMinutes();
      const bkEndMin = bkStartMin + (bk.durationMinutes > 0 ? bk.durationMinutes : 0) + buffer;
      occupied.push({ startMin: bkStartMin, endMin: bkEndMin });
    }

    // ── Steps 3–5: Partition windows → slots, applying lead-time + booking subtract ──
    const slots: string[] = [];

    for (const win of windows) {
      let slotStart = win.startMin;
      while (slotStart + duration <= win.endMin) {
        const slotEnd = slotStart + duration;

        // Step 3: past-time + lead-time cutoff
        const slotStartUtc = minutesToUtcDate(isoDate, slotStart);
        if (slotStartUtc.getTime() < earliestMs) {
          slotStart += slotStep;
          continue;
        }

        // Step 5: booking overlap check
        const isOccupied = occupied.some((o) =>
          overlaps(slotStart, slotEnd, o.startMin, o.endMin),
        );
        if (!isOccupied) {
          slots.push(toSlotIso(slotStartUtc));
        }

        slotStart += slotStep;
      }
    }

    return { date: isoDate, slots };
  });
}
