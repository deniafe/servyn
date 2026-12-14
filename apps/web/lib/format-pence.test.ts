import { describe, expect, it } from "vitest";
import { formatPence, penceFromGBPInput } from "./format-pence";

describe("formatPence", () => {
  it("formats whole-pound amounts", () => {
    expect(formatPence(1200)).toBe("£12.00");
  });
  it("formats amounts with pence remainder", () => {
    expect(formatPence(1055)).toBe("£10.55");
  });
  it("pads single-digit pence", () => {
    expect(formatPence(1409)).toBe("£14.09");
  });
  it("formats zero", () => {
    expect(formatPence(0)).toBe("£0.00");
  });
  it("formats negatives with a leading sign", () => {
    expect(formatPence(-250)).toBe("-£2.50");
  });
  it("tolerates non-finite input without throwing", () => {
    expect(formatPence(Number.NaN)).toBe("£0.00");
  });
});

describe("penceFromGBPInput", () => {
  it("converts a pounds string to pence", () => {
    expect(penceFromGBPInput("12.34")).toBe(1234);
  });
  it("returns zero for invalid input", () => {
    expect(penceFromGBPInput("abc")).toBe(0);
    expect(penceFromGBPInput("")).toBe(0);
  });
});
