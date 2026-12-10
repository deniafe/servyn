import { describe, expect, it } from "vitest";
import { isValidIsoDate, SlotsQuerySchema } from "./slots";

describe("SlotsQuerySchema & isValidIsoDate", () => {
  it("accepts valid YYYY-MM-DD calendar dates and rejects invalid or rollover dates", () => {
    expect(isValidIsoDate("2026-01-20")).toBe(true);
    expect(isValidIsoDate("2024-02-29")).toBe(true);
    expect(isValidIsoDate("2026-02-29")).toBe(false);
    expect(isValidIsoDate("2026-02-31")).toBe(false);
    expect(isValidIsoDate("2026-99-99")).toBe(false);

    expect(SlotsQuerySchema.safeParse({ from: "2026-01-20", to: "2026-01-26" }).success).toBe(true);
    expect(SlotsQuerySchema.safeParse({ from: "2026-99-99", to: "2026-01-26" }).success).toBe(false);
    expect(SlotsQuerySchema.safeParse({ from: "2026-02-31", to: "2026-03-05" }).success).toBe(false);
  });
});
