import { describe, expect, it } from "vitest";
import { computeFreeSlots } from "./availability";
import type { AvailabilityInput } from "./availability";
import type { AvailabilityRuleRow, AvailabilityExceptionRow } from "@servyn/db";

// ── Helpers ───────────────────────────────────────────────────────────────────

function makeRule(
  overrides: Partial<AvailabilityRuleRow> & { weekday: number; start: string; end: string },
): AvailabilityRuleRow {
  return {
    id: "rule-1",
    vendorId: "vendor-1",
    effectiveFrom: null,
    effectiveTo: null,
    createdAt: new Date("2026-01-01T00:00:00.000Z"),
    ...overrides,
  };
}

function makeException(
  overrides: Partial<AvailabilityExceptionRow> & {
    date: Date;
    kind: "unavailable" | "available_override";
  },
): AvailabilityExceptionRow {
  return {
    id: "ex-1",
    vendorId: "vendor-1",
    start: null,
    end: null,
    createdAt: new Date("2026-01-01T00:00:00.000Z"),
    ...overrides,
  };
}

function baseInput(overrides: Partial<AvailabilityInput> = {}): AvailabilityInput {
  return {
    vendorId: "vendor-1",
    serviceId: "service-1",
    durationMinutes: 60,
    leadTimeMinutes: 0,
    bufferMinutes: 0,
    rules: [],
    exceptions: [],
    existingBookings: [],
    fromDate: "2026-01-05", // Monday
    toDate: "2026-01-05",
    nowUtc: new Date("2026-01-05T07:00:00.000Z"),
    ...overrides,
  };
}

// ── Tests ─────────────────────────────────────────────────────────────────────

describe("computeFreeSlots", () => {
  // 1. Mon–Fri rule → slots on weekday, empty on weekend
  it("returns slots on a weekday matching a Mon–Fri rule", () => {
    const rules = [1, 2, 3, 4, 5].map((wd) =>
      makeRule({ id: `rule-${wd}`, weekday: wd, start: "09:00", end: "17:00" }),
    );
    // Monday 2026-01-05
    const result = computeFreeSlots(
      baseInput({ rules, fromDate: "2026-01-05", toDate: "2026-01-05" }),
    );
    expect(result).toHaveLength(1);
    expect(result[0]!.date).toBe("2026-01-05");
    expect(result[0]!.slots.length).toBeGreaterThan(0);
    expect(result[0]!.slots[0]).toBe("2026-01-05T09:00:00.000Z");
  });

  it("returns empty slots on a weekend day with Mon–Fri rules only", () => {
    const rules = [1, 2, 3, 4, 5].map((wd) =>
      makeRule({ id: `rule-${wd}`, weekday: wd, start: "09:00", end: "17:00" }),
    );
    // Saturday 2026-01-10
    const result = computeFreeSlots(
      baseInput({ rules, fromDate: "2026-01-10", toDate: "2026-01-10" }),
    );
    expect(result[0]!.slots).toHaveLength(0);
  });

  // 2. 60-min duration + 15-min buffer → slots at 09:00, 10:15, 11:30, ...
  it("applies buffer correctly to generate slots at correct intervals", () => {
    const rules = [makeRule({ weekday: 1, start: "09:00", end: "12:00" })];
    const result = computeFreeSlots(
      baseInput({
        rules,
        durationMinutes: 60,
        bufferMinutes: 15,
        fromDate: "2026-01-05",
        toDate: "2026-01-05",
      }),
    );
    const slots = result[0]!.slots;
    // 09:00, 10:15 — 11:30 would exceed window end (11:30 + 60 = 12:30 > 12:00)
    expect(slots).toEqual([
      "2026-01-05T09:00:00.000Z",
      "2026-01-05T10:15:00.000Z",
    ]);
  });

  // 3. available_override exception adds a Saturday window that rules don't cover
  it("available_override opens a day that rules would leave closed", () => {
    const rules = [1, 2, 3, 4, 5].map((wd) =>
      makeRule({ id: `rule-${wd}`, weekday: wd, start: "09:00", end: "17:00" }),
    );
    const exceptions = [
      makeException({
        date: new Date("2026-01-10T00:00:00.000Z"), // Saturday
        kind: "available_override",
        start: "10:00",
        end: "14:00",
      }),
    ];
    const result = computeFreeSlots(
      baseInput({ rules, exceptions, fromDate: "2026-01-10", toDate: "2026-01-10" }),
    );
    expect(result[0]!.slots.length).toBeGreaterThan(0);
    expect(result[0]!.slots[0]).toBe("2026-01-10T10:00:00.000Z");
  });

  // 4. unavailable exception blanks out a weekday that rules would open
  it("unavailable exception removes all slots for the day", () => {
    const rules = [makeRule({ weekday: 1, start: "09:00", end: "17:00" })];
    const exceptions = [
      makeException({
        date: new Date("2026-01-05T00:00:00.000Z"), // Monday
        kind: "unavailable",
      }),
    ];
    const result = computeFreeSlots(
      baseInput({ rules, exceptions, fromDate: "2026-01-05", toDate: "2026-01-05" }),
    );
    expect(result[0]!.slots).toHaveLength(0);
  });

  // 5. Lead time cuts off past slots on today
  it("lead time removes slots too close to now", () => {
    // Now is 10:30 UTC, lead time 60 min → earliest bookable slot is 11:30
    const rules = [makeRule({ weekday: 1, start: "09:00", end: "17:00" })];
    const result = computeFreeSlots(
      baseInput({
        rules,
        durationMinutes: 60,
        bufferMinutes: 0,
        leadTimeMinutes: 60,
        fromDate: "2026-01-05",
        toDate: "2026-01-05",
        nowUtc: new Date("2026-01-05T10:30:00.000Z"),
      }),
    );
    const slots = result[0]!.slots;
    // 09:00, 10:00, 11:00 are within lead time (earlier than nowUtc + 60min = 11:30);
    // first valid slot is 12:00 (hourly steps from 09:00: 09, 10, 11, 12...)
    for (const slot of slots) {
      const slotTime = new Date(slot).getTime();
      expect(slotTime).toBeGreaterThanOrEqual(
        new Date("2026-01-05T11:30:00.000Z").getTime(),
      );
    }
    // 12:00 is the first valid slot (hourly grid skips 11:30)
    expect(slots[0]).toBe("2026-01-05T12:00:00.000Z");
  });

  // 6. Existing booking occupies 10:00–11:00 → 10:00 slot removed; 11:00 is next
  it("subtracts an existing booking from available slots", () => {
    const rules = [makeRule({ weekday: 1, start: "09:00", end: "13:00" })];
    const existingBookings = [
      {
        scheduledAt: new Date("2026-01-05T10:00:00.000Z"),
        durationMinutes: 60,
        status: "confirmed",
      },
    ];
    const result = computeFreeSlots(
      baseInput({
        rules,
        existingBookings,
        durationMinutes: 60,
        bufferMinutes: 0,
        fromDate: "2026-01-05",
        toDate: "2026-01-05",
      }),
    );
    const slots = result[0]!.slots;
    expect(slots).not.toContain("2026-01-05T10:00:00.000Z");
    expect(slots).toContain("2026-01-05T09:00:00.000Z");
    expect(slots).toContain("2026-01-05T11:00:00.000Z");
  });

  // 7. available_override with explicit start/end overrides only that window
  it("available_override with start/end only opens that specific window", () => {
    const rules = [makeRule({ weekday: 1, start: "09:00", end: "17:00" })];
    const exceptions = [
      makeException({
        date: new Date("2026-01-05T00:00:00.000Z"),
        kind: "available_override",
        start: "14:00",
        end: "16:00",
      }),
    ];
    const result = computeFreeSlots(
      baseInput({
        rules,
        exceptions,
        durationMinutes: 60,
        bufferMinutes: 0,
        fromDate: "2026-01-05",
        toDate: "2026-01-05",
      }),
    );
    const slots = result[0]!.slots;
    // Only 14:00 and 15:00 — not 09:00–13:00
    expect(slots).toEqual([
      "2026-01-05T14:00:00.000Z",
      "2026-01-05T15:00:00.000Z",
    ]);
  });

  // 8. Query spanning multiple days returns one DaySlots per day
  it("returns one DaySlots entry per requested date", () => {
    const rules = [1, 2, 3, 4, 5].map((wd) =>
      makeRule({ id: `rule-${wd}`, weekday: wd, start: "09:00", end: "17:00" }),
    );
    // Mon–Sun = 7 days
    const result = computeFreeSlots(
      baseInput({ rules, fromDate: "2026-01-05", toDate: "2026-01-11" }),
    );
    expect(result).toHaveLength(7);
    expect(result.map((d) => d.date)).toEqual([
      "2026-01-05",
      "2026-01-06",
      "2026-01-07",
      "2026-01-08",
      "2026-01-09",
      "2026-01-10",
      "2026-01-11",
    ]);
    // Mon–Fri have slots, Sat–Sun do not
    for (const day of result) {
      const dow = new Date(`${day.date}T00:00:00.000Z`).getUTCDay();
      if (dow >= 1 && dow <= 5) {
        expect(day.slots.length).toBeGreaterThan(0);
      } else {
        expect(day.slots).toHaveLength(0);
      }
    }
  });

  // 9. effectiveFrom / effectiveTo on a rule gates when it applies
  it("rule with effectiveFrom in the future is not applied before that date", () => {
    const rules = [
      makeRule({
        weekday: 1,
        start: "09:00",
        end: "17:00",
        effectiveFrom: new Date("2026-02-01T00:00:00.000Z"), // future
      }),
    ];
    const result = computeFreeSlots(
      baseInput({ rules, fromDate: "2026-01-05", toDate: "2026-01-05" }),
    );
    expect(result[0]!.slots).toHaveLength(0);
  });

  it("rule with effectiveTo in the past is not applied after that date", () => {
    const rules = [
      makeRule({
        weekday: 1,
        start: "09:00",
        end: "17:00",
        effectiveTo: new Date("2025-12-31T00:00:00.000Z"), // past
      }),
    ];
    const result = computeFreeSlots(
      baseInput({ rules, fromDate: "2026-01-05", toDate: "2026-01-05" }),
    );
    expect(result[0]!.slots).toHaveLength(0);
  });

  // 10. Zero-duration guard (treats as 30 minutes, doesn't infinite-loop)
  it("treats durationMinutes=0 as 30 minutes without hanging", () => {
    const rules = [makeRule({ weekday: 1, start: "09:00", end: "10:00" })];
    const result = computeFreeSlots(
      baseInput({
        rules,
        durationMinutes: 0,
        fromDate: "2026-01-05",
        toDate: "2026-01-05",
      }),
    );
    // 2 × 30-min slots within 09:00–10:00
    expect(result[0]!.slots).toHaveLength(2);
    expect(result[0]!.slots[0]).toBe("2026-01-05T09:00:00.000Z");
    expect(result[0]!.slots[1]).toBe("2026-01-05T09:30:00.000Z");
  });

  // 11. Max range truncation (91-day request → 90 days returned)
  it("truncates the range to 90 days when more is requested", () => {
    const rules = [0, 1, 2, 3, 4, 5, 6].map((wd) =>
      makeRule({ id: `rule-${wd}`, weekday: wd, start: "09:00", end: "17:00" }),
    );
    const from = "2026-01-01";
    const to = "2026-04-11"; // 100 days later
    const result = computeFreeSlots(baseInput({ rules, fromDate: from, toDate: to }));
    expect(result).toHaveLength(90);
  });

  // 12. Rule with midnight start "00:00" and near-midnight end "23:59"
  it("handles a window spanning 00:00 to 23:59 without error", () => {
    const rules = [makeRule({ weekday: 1, start: "00:00", end: "23:59" })];
    const result = computeFreeSlots(
      baseInput({
        rules,
        durationMinutes: 60,
        bufferMinutes: 0,
        fromDate: "2026-01-05",
        toDate: "2026-01-05",
        nowUtc: new Date("2026-01-05T00:00:00.000Z"),
      }),
    );
    const slots = result[0]!.slots;
    // 23 slots: 00:00 through 22:00 (23:00 start + 60 min = 24:00 which exceeds 23:59)
    expect(slots.length).toBe(23);
    expect(slots[0]).toBe("2026-01-05T00:00:00.000Z");
    expect(slots[22]).toBe("2026-01-05T22:00:00.000Z");
  });

  // 13. Cancelled/declined bookings do not block slots
  it("does not subtract cancelled or declined bookings", () => {
    const rules = [makeRule({ weekday: 1, start: "09:00", end: "12:00" })];
    const existingBookings = [
      {
        scheduledAt: new Date("2026-01-05T10:00:00.000Z"),
        durationMinutes: 60,
        status: "cancelled",
      },
      {
        scheduledAt: new Date("2026-01-05T11:00:00.000Z"),
        durationMinutes: 60,
        status: "declined",
      },
    ];
    const result = computeFreeSlots(
      baseInput({
        rules,
        existingBookings,
        durationMinutes: 60,
        bufferMinutes: 0,
        fromDate: "2026-01-05",
        toDate: "2026-01-05",
      }),
    );
    const slots = result[0]!.slots;
    // All three slots should be available
    expect(slots).toContain("2026-01-05T09:00:00.000Z");
    expect(slots).toContain("2026-01-05T10:00:00.000Z");
    expect(slots).toContain("2026-01-05T11:00:00.000Z");
  });

  // 14. fromDate === toDate is a valid single-day query
  it("handles a single-day query (fromDate === toDate)", () => {
    const rules = [makeRule({ weekday: 3, start: "10:00", end: "12:00" })];
    // Wednesday 2026-01-07
    const result = computeFreeSlots(
      baseInput({
        rules,
        durationMinutes: 60,
        fromDate: "2026-01-07",
        toDate: "2026-01-07",
      }),
    );
    expect(result).toHaveLength(1);
    expect(result[0]!.date).toBe("2026-01-07");
    expect(result[0]!.slots).toEqual([
      "2026-01-07T10:00:00.000Z",
      "2026-01-07T11:00:00.000Z",
    ]);
  });

  // 15. leadTimeMinutes === 0 still excludes slots earlier than nowUtc
  it("excludes past slots on today even when leadTimeMinutes is 0", () => {
    const rules = [makeRule({ weekday: 1, start: "09:00", end: "13:00" })];
    const result = computeFreeSlots(
      baseInput({
        rules,
        leadTimeMinutes: 0,
        durationMinutes: 60,
        fromDate: "2026-01-05",
        toDate: "2026-01-05",
        nowUtc: new Date("2026-01-05T10:30:00.000Z"),
      }),
    );
    expect(result[0]!.slots).toEqual([
      "2026-01-05T11:00:00.000Z",
      "2026-01-05T12:00:00.000Z",
    ]);
  });

  // 16. Multiple available_override exceptions on the same day are preserved
  it("supports multiple available_override windows on the same day", () => {
    const exceptions = [
      makeException({
        id: "ex-am",
        date: new Date("2026-01-10T00:00:00.000Z"),
        kind: "available_override",
        start: "09:00",
        end: "11:00",
      }),
      makeException({
        id: "ex-pm",
        date: new Date("2026-01-10T00:00:00.000Z"),
        kind: "available_override",
        start: "14:00",
        end: "16:00",
      }),
    ];
    const result = computeFreeSlots(
      baseInput({
        exceptions,
        durationMinutes: 60,
        fromDate: "2026-01-10",
        toDate: "2026-01-10",
      }),
    );
    expect(result[0]!.slots).toEqual([
      "2026-01-10T09:00:00.000Z",
      "2026-01-10T10:00:00.000Z",
      "2026-01-10T14:00:00.000Z",
      "2026-01-10T15:00:00.000Z",
    ]);
  });

  // 17. unavailable exception takes precedence over available_override regardless of order
  it("unavailable takes precedence over available_override regardless of order", () => {
    const exceptions = [
      makeException({
        id: "ex-1",
        date: new Date("2026-01-05T00:00:00.000Z"),
        kind: "unavailable",
      }),
      makeException({
        id: "ex-2",
        date: new Date("2026-01-05T00:00:00.000Z"),
        kind: "available_override",
        start: "09:00",
        end: "12:00",
      }),
    ];
    const result = computeFreeSlots(
      baseInput({ exceptions, fromDate: "2026-01-05", toDate: "2026-01-05" }),
    );
    expect(result[0]!.slots).toEqual([]);
  });

  // 18. Non-midnight effectiveFrom still includes the start date
  it("includes rule on effectiveFrom date even when timestamp is non-midnight", () => {
    const rules = [
      makeRule({
        weekday: 1,
        start: "09:00",
        end: "11:00",
        effectiveFrom: new Date("2026-01-05T14:30:00.000Z"),
      }),
    ];
    const result = computeFreeSlots(
      baseInput({ rules, fromDate: "2026-01-05", toDate: "2026-01-05" }),
    );
    expect(result[0]!.slots).toEqual([
      "2026-01-05T09:00:00.000Z",
      "2026-01-05T10:00:00.000Z",
    ]);
  });

  // 19. Existing booking reserves trailing bufferMinutes
  it("reserves trailing bufferMinutes after an existing booking", () => {
    const rules = [makeRule({ weekday: 1, start: "09:00", end: "13:00" })];
    const existingBookings = [
      {
        scheduledAt: new Date("2026-01-05T09:00:00.000Z"),
        durationMinutes: 60,
        status: "confirmed",
      },
    ];
    const result = computeFreeSlots(
      baseInput({
        rules,
        existingBookings,
        durationMinutes: 60,
        bufferMinutes: 15,
        fromDate: "2026-01-05",
        toDate: "2026-01-05",
      }),
    );
    // 09:00 booking + 15m buffer occupies [09:00, 10:15); 10:15 is the next valid slot
    expect(result[0]!.slots).toEqual(["2026-01-05T10:15:00.000Z", "2026-01-05T11:30:00.000Z"]);
  });

  // 20. Invalid dates return empty array safely without throwing RangeError
  it("returns empty array safely for invalid calendar dates", () => {
    const rules = [makeRule({ weekday: 1, start: "09:00", end: "12:00" })];
    expect(computeFreeSlots(baseInput({ rules, fromDate: "2026-99-99", toDate: "2026-99-99" }))).toEqual([]);
  });
});
