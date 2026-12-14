import { describe, it, expect } from "vitest";
import { softModerationFilter } from "./moderation";

describe("softModerationFilter", () => {
  it("returns false for clean text", () => {
    expect(softModerationFilter("Really enjoyed the braiding service, very professional!")).toBe(
      false,
    );
  });

  it("returns false for empty string", () => {
    expect(softModerationFilter("")).toBe(false);
  });

  it("flags profanity", () => {
    expect(softModerationFilter("This was absolute shit service")).toBe(true);
    expect(softModerationFilter("What a fucking waste of money")).toBe(true);
  });

  it("flags UK postcode", () => {
    expect(softModerationFilter("Meet me at M1 1AA for the appointment")).toBe(true);
    expect(softModerationFilter("Address is SW1A 1AA")).toBe(true);
  });

  it("flags UK phone number", () => {
    expect(softModerationFilter("Call me on 07711 123456")).toBe(true);
    expect(softModerationFilter("Ring +447711123456")).toBe(true);
    expect(softModerationFilter("0161 234 5678 is her number")).toBe(true);
  });

  it("flags email address", () => {
    expect(softModerationFilter("Contact me at vendor@example.com")).toBe(true);
  });

  it("does not flag a plain review mentioning a city name", () => {
    expect(softModerationFilter("Best hairdresser in Manchester!")).toBe(false);
  });

  it("is case-insensitive for profanity", () => {
    expect(softModerationFilter("What a CUNT move")).toBe(true);
    expect(softModerationFilter("Absolute Wanker")).toBe(true);
  });
});
