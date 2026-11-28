import { describe, expect, it } from "vitest";
import { coarsenCoordinate, toPublicLocation } from "./public-location";

describe("public-location", () => {
  it("rounds coordinates to ~1km precision", () => {
    expect(coarsenCoordinate(53.46312345)).toBe(53.46);
    expect(coarsenCoordinate(-2.24998765)).toBe(-2.25);
  });

  it("returns undefined for missing or invalid values", () => {
    expect(coarsenCoordinate(null)).toBeUndefined();
    expect(coarsenCoordinate(Number.NaN)).toBeUndefined();
    expect(toPublicLocation({ lat: undefined, lng: null })).toEqual({
      lat: undefined,
      lng: undefined,
    });
  });
});
