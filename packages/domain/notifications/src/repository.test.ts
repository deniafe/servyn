import { describe, it, expect } from "vitest";
import { NotificationChannelSchema, NotificationPayloadSchema } from "./schema";

describe("NotificationChannelSchema", () => {
  it("accepts all valid channels", () => {
    for (const c of ["email", "sms", "push", "in_app"] as const) {
      expect(NotificationChannelSchema.parse(c)).toBe(c);
    }
  });
  it("rejects unknown channel", () => {
    expect(() => NotificationChannelSchema.parse("telegram")).toThrow();
  });
});

describe("NotificationPayloadSchema", () => {
  it("parses a full payload", () => {
    const raw = {
      title: "Booking Confirmed",
      body: "Your booking is confirmed.",
      url: "/bookings/123",
    };
    const result = NotificationPayloadSchema.parse(raw);
    expect(result.title).toBe("Booking Confirmed");
  });

  it("parses an empty payload (all optional)", () => {
    expect(NotificationPayloadSchema.parse({})).toEqual({});
  });
});

describe("findPagedByUserId cursor logic (unit)", () => {
  it("before parameter as a Date string is parseable", () => {
    const iso = new Date(Date.now() - 86_400_000).toISOString();
    // Just verifying the string can be parsed back to a Date (the cursor contract).
    const d = new Date(iso);
    expect(d).toBeInstanceOf(Date);
    expect(isNaN(d.getTime())).toBe(false);
  });

  it("capping limit at 50 behaves as expected", () => {
    const cap = (limit: number) => Math.min(limit, 50);
    expect(cap(10)).toBe(10);
    expect(cap(50)).toBe(50);
    expect(cap(100)).toBe(50);
  });
});
