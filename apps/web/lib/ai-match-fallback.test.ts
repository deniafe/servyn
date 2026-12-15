import { describe, expect, it } from "vitest";
import { parseNaturalLanguageSearchQuery } from "./ai-match-fallback";

describe("parseNaturalLanguageSearchQuery", () => {
  it("extracts keywords, price ceiling, and location from a conversational prompt", () => {
    const parsed = parseNaturalLanguageSearchQuery(
      "braids or childcare in Manchester this weekend under £80",
    );
    expect(parsed.maxPriceMinor).toBe(8000);
    expect(parsed.locationQuery).toBe("manchester");
    expect(parsed.keywords).toEqual(["braids", "childcare"]);
  });

  it("extracts UK postcode and price ceiling", () => {
    const parsed = parseNaturalLanguageSearchQuery(
      "Knotless braids under £65 near M15 5RN Saturday morning",
    );
    expect(parsed.maxPriceMinor).toBe(6500);
    expect(parsed.locationQuery).toBe("M15 5RN");
    expect(parsed.keywords).toEqual(["knotless", "braids"]);
  });

  it("handles queries without price or location", () => {
    const parsed = parseNaturalLanguageSearchQuery("jollof catering");
    expect(parsed.maxPriceMinor).toBeUndefined();
    expect(parsed.locationQuery).toBeUndefined();
    expect(parsed.keywords).toEqual(["jollof", "catering"]);
  });
});
