import { describe, it, expect } from "vitest";
import {
  ChildcareDetailsSchema,
  ChildDetailsSchema,
  SafeguardingReportSchema,
} from "./childcare";

describe("ChildDetailsSchema", () => {
  it("accepts valid child details", () => {
    expect(ChildDetailsSchema.safeParse({ firstName: "Amara", ageYears: 5 }).success).toBe(true);
  });

  it("rejects age > 17", () => {
    expect(ChildDetailsSchema.safeParse({ firstName: "Amara", ageYears: 18 }).success).toBe(false);
  });

  it("rejects negative age", () => {
    expect(ChildDetailsSchema.safeParse({ firstName: "Amara", ageYears: -1 }).success).toBe(false);
  });

  it("accepts age 0 (infant)", () => {
    expect(ChildDetailsSchema.safeParse({ firstName: "Baby", ageYears: 0 }).success).toBe(true);
  });

  it("rejects empty first name", () => {
    expect(ChildDetailsSchema.safeParse({ firstName: "", ageYears: 3 }).success).toBe(false);
  });
});

describe("ChildcareDetailsSchema", () => {
  const validPayload = {
    guardianName: "Jane Parent",
    emergencyContactName: "John Emergency",
    emergencyContactPhone: "07700900000",
    children: [{ firstName: "Amara", ageYears: 5 }],
    parentalConsentGiven: true as const,
    consentGivenAt: "2025-01-01T12:00:00.000Z",
  };

  it("accepts a valid payload", () => {
    expect(ChildcareDetailsSchema.safeParse(validPayload).success).toBe(true);
  });

  it("rejects when parentalConsentGiven is false", () => {
    expect(
      ChildcareDetailsSchema.safeParse({ ...validPayload, parentalConsentGiven: false }).success,
    ).toBe(false);
  });

  it("rejects when parentalConsentGiven is omitted", () => {
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { parentalConsentGiven: _consent, ...rest } = validPayload;
    expect(ChildcareDetailsSchema.safeParse(rest).success).toBe(false);
  });

  it("rejects empty children array", () => {
    expect(ChildcareDetailsSchema.safeParse({ ...validPayload, children: [] }).success).toBe(false);
  });

  it("rejects more than 10 children", () => {
    const tooMany = Array.from({ length: 11 }, (_, i) => ({
      firstName: `Child${i}`,
      ageYears: i,
    }));
    expect(ChildcareDetailsSchema.safeParse({ ...validPayload, children: tooMany }).success).toBe(
      false,
    );
  });

  it("rejects child with age > 17", () => {
    expect(
      ChildcareDetailsSchema.safeParse({
        ...validPayload,
        children: [{ firstName: "Teen", ageYears: 18 }],
      }).success,
    ).toBe(false);
  });

  it("rejects when guardianName is empty", () => {
    expect(ChildcareDetailsSchema.safeParse({ ...validPayload, guardianName: "" }).success).toBe(
      false,
    );
  });

  it("rejects invalid consentGivenAt (not ISO datetime)", () => {
    expect(
      ChildcareDetailsSchema.safeParse({
        ...validPayload,
        consentGivenAt: "not-a-date",
      }).success,
    ).toBe(false);
  });
});

describe("SafeguardingReportSchema", () => {
  it("accepts a valid report", () => {
    expect(
      SafeguardingReportSchema.safeParse({
        bookingId: "bk_01",
        description: "A concern about the provider's behaviour during the session.",
      }).success,
    ).toBe(true);
  });

  it("rejects description shorter than 10 characters", () => {
    expect(
      SafeguardingReportSchema.safeParse({ bookingId: "bk_01", description: "Short" }).success,
    ).toBe(false);
  });

  it("rejects empty bookingId", () => {
    expect(
      SafeguardingReportSchema.safeParse({
        bookingId: "",
        description: "A concern about the provider.",
      }).success,
    ).toBe(false);
  });

  it("rejects more than 5 attachment keys", () => {
    expect(
      SafeguardingReportSchema.safeParse({
        bookingId: "bk_01",
        description: "Description here.",
        attachmentKeys: ["a", "b", "c", "d", "e", "f"],
      }).success,
    ).toBe(false);
  });

  it("accepts optional attachmentKeys within limit", () => {
    expect(
      SafeguardingReportSchema.safeParse({
        bookingId: "bk_01",
        description: "Description here.",
        attachmentKeys: ["key1", "key2"],
      }).success,
    ).toBe(true);
  });
});
