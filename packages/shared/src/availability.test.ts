import { describe, it, expect } from "vitest";
import {
  AvailabilityPatchSchema,
  WeekdayRuleSchema,
  isoTimeStringSchema,
  isoDateStringSchema,
} from "./availability.js";

describe("isoTimeStringSchema", () => {
  it("accepts HH:MM", () => {
    expect(isoTimeStringSchema.parse("09:00")).toBe("09:00");
    expect(isoTimeStringSchema.parse("23:45")).toBe("23:45");
  });

  it("accepts HH:MM:SS", () => {
    expect(isoTimeStringSchema.parse("09:00:00")).toBe("09:00:00");
  });

  it("rejects invalid formats", () => {
    expect(() => isoTimeStringSchema.parse("9:00")).toThrow();
    expect(() => isoTimeStringSchema.parse("09:0")).toThrow();
    expect(() => isoTimeStringSchema.parse("09:60")).not.toThrow(); // regex only, not range
  });
});

describe("isoDateStringSchema", () => {
  it("accepts YYYY-MM-DD", () => {
    expect(isoDateStringSchema.parse("2026-12-25")).toBe("2026-12-25");
  });

  it("rejects invalid formats", () => {
    expect(() => isoDateStringSchema.parse("12-25-2026")).toThrow();
    expect(() => isoDateStringSchema.parse("2026/12/25")).toThrow();
  });
});

describe("WeekdayRuleSchema", () => {
  it("parses a valid rule", () => {
    const result = WeekdayRuleSchema.parse({ weekday: 1, start: "09:00", end: "17:00" });
    expect(result.weekday).toBe(1);
    expect(result.start).toBe("09:00");
  });

  it("rejects out-of-range weekday", () => {
    expect(() => WeekdayRuleSchema.parse({ weekday: 7, start: "09:00", end: "17:00" })).toThrow();
    expect(() => WeekdayRuleSchema.parse({ weekday: -1, start: "09:00", end: "17:00" })).toThrow();
  });
});

describe("AvailabilityPatchSchema", () => {
  it("parses upsert_weekday_rule", () => {
    const result = AvailabilityPatchSchema.parse({
      kind: "upsert_weekday_rule",
      weekday: 1,
      start: "09:00",
      end: "17:00",
    });
    expect(result.kind).toBe("upsert_weekday_rule");
  });

  it("parses upsert_weekday_rule with effective dates", () => {
    const result = AvailabilityPatchSchema.parse({
      kind: "upsert_weekday_rule",
      weekday: 1,
      start: "09:00",
      end: "17:00",
      effectiveFrom: "2026-12-01",
      effectiveTo: "2027-03-31",
    });
    if (result.kind !== "upsert_weekday_rule") throw new Error("wrong kind");
    expect(result.effectiveFrom).toBe("2026-12-01");
  });

  it("parses delete_weekday_rules", () => {
    const result = AvailabilityPatchSchema.parse({ kind: "delete_weekday_rules", weekday: 0 });
    expect(result.kind).toBe("delete_weekday_rules");
    expect(result).toMatchObject({ weekday: 0 });
  });

  it("parses replace_all_rules with empty array", () => {
    const result = AvailabilityPatchSchema.parse({ kind: "replace_all_rules", rules: [] });
    if (result.kind !== "replace_all_rules") throw new Error("wrong kind");
    expect(result.rules).toHaveLength(0);
  });

  it("parses replace_all_rules with multiple rules", () => {
    const result = AvailabilityPatchSchema.parse({
      kind: "replace_all_rules",
      rules: [
        { weekday: 1, start: "09:00", end: "17:00" },
        { weekday: 2, start: "10:00", end: "16:00" },
      ],
    });
    if (result.kind !== "replace_all_rules") throw new Error("wrong kind");
    expect(result.rules).toHaveLength(2);
  });

  it("parses add_exception (unavailable)", () => {
    const result = AvailabilityPatchSchema.parse({
      kind: "add_exception",
      dates: ["2026-12-25", "2026-12-26"],
      exceptionKind: "unavailable",
    });
    expect(result.kind).toBe("add_exception");
    if (result.kind !== "add_exception") throw new Error("wrong kind");
    expect(result.dates).toHaveLength(2);
    expect(result.exceptionKind).toBe("unavailable");
  });

  it("parses add_exception (available_override with times)", () => {
    const result = AvailabilityPatchSchema.parse({
      kind: "add_exception",
      dates: ["2026-12-27"],
      exceptionKind: "available_override",
      start: "10:00",
      end: "14:00",
    });
    if (result.kind !== "add_exception") throw new Error("wrong kind");
    expect(result.exceptionKind).toBe("available_override");
    expect(result.start).toBe("10:00");
  });

  it("rejects add_exception with empty dates", () => {
    expect(() =>
      AvailabilityPatchSchema.parse({
        kind: "add_exception",
        dates: [],
        exceptionKind: "unavailable",
      }),
    ).toThrow();
  });

  it("parses delete_exception", () => {
    const result = AvailabilityPatchSchema.parse({
      kind: "delete_exception",
      id: "01J00000000000000000000001",
    });
    expect(result.kind).toBe("delete_exception");
    if (result.kind !== "delete_exception") throw new Error("wrong kind");
    expect(result.id).toBe("01J00000000000000000000001");
  });

  it("rejects unknown kind", () => {
    expect(() =>
      AvailabilityPatchSchema.parse({ kind: "unknown_kind", weekday: 1 }),
    ).toThrow();
  });
});

describe("AvailabilityPatchSchema time/date ordering", () => {
  it("rejects a weekday rule whose end is not after start", () => {
    expect(() =>
      AvailabilityPatchSchema.parse({ kind: "upsert_weekday_rule", weekday: 1, start: "18:00", end: "09:00" }),
    ).toThrow();
    expect(() =>
      AvailabilityPatchSchema.parse({ kind: "upsert_weekday_rule", weekday: 1, start: "09:00", end: "09:00" }),
    ).toThrow();
  });

  it("rejects effectiveTo before effectiveFrom", () => {
    expect(() =>
      AvailabilityPatchSchema.parse({
        kind: "upsert_weekday_rule",
        weekday: 1,
        start: "09:00",
        end: "17:00",
        effectiveFrom: "2027-02-01",
        effectiveTo: "2027-01-01",
      }),
    ).toThrow();
  });

  it("rejects replace_all_rules containing an inverted window", () => {
    expect(() =>
      AvailabilityPatchSchema.parse({
        kind: "replace_all_rules",
        rules: [{ weekday: 1, start: "17:00", end: "09:00" }],
      }),
    ).toThrow();
  });

  it("requires valid hours for available_override but not for unavailable", () => {
    expect(() =>
      AvailabilityPatchSchema.parse({ kind: "add_exception", dates: ["2027-01-05"], exceptionKind: "available_override" }),
    ).toThrow();
    expect(() =>
      AvailabilityPatchSchema.parse({
        kind: "add_exception",
        dates: ["2027-01-05"],
        exceptionKind: "available_override",
        start: "17:00",
        end: "10:00",
      }),
    ).toThrow();
    expect(
      AvailabilityPatchSchema.parse({ kind: "add_exception", dates: ["2027-01-05"], exceptionKind: "unavailable" }).kind,
    ).toBe("add_exception");
  });
});
