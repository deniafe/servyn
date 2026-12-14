import { describe, it, expect } from "vitest";
import {
  NotificationSendEventSchema,
  NotificationPreferencesSchema,
  NOTIFICATION_EVENT_TYPES,
} from "./notification";

describe("NotificationSendEventSchema", () => {
  it("parses a valid event with email and in_app", () => {
    const event = NotificationSendEventSchema.parse({
      userId: "user-123",
      eventType: "booking_accepted",
      channels: ["email", "in_app"],
      email: { to: "user@example.com", subject: "Booking accepted", text: "Your booking..." },
      inApp: { title: "Booking accepted", body: "Your booking is confirmed." },
    });
    expect(event.userId).toBe("user-123");
    expect(event.channels).toContain("email");
  });

  it("parses a valid event without optional email/inApp", () => {
    const event = NotificationSendEventSchema.parse({
      userId: "user-123",
      eventType: "payout_released",
      channels: ["in_app"],
      inApp: { title: "Paid!", body: "£50 released." },
    });
    expect(event.email).toBeUndefined();
  });

  it("rejects unknown event type", () => {
    expect(() =>
      NotificationSendEventSchema.parse({
        userId: "user-123",
        eventType: "not_a_real_event",
        channels: ["in_app"],
      }),
    ).toThrow();
  });

  it("rejects invalid email address", () => {
    expect(() =>
      NotificationSendEventSchema.parse({
        userId: "user-123",
        eventType: "booking_accepted",
        channels: ["email"],
        email: { to: "not-an-email", subject: "Hi", text: "Body" },
      }),
    ).toThrow();
  });
});

describe("NotificationPreferencesSchema", () => {
  it("applies defaults when given an empty object", () => {
    const prefs = NotificationPreferencesSchema.parse({});
    expect(prefs.email).toBe(true);
    expect(prefs.sms).toBe(false);
    expect(prefs.push).toBe(false);
    expect(prefs.overrides).toEqual({});
  });

  it("preserves explicit values", () => {
    const prefs = NotificationPreferencesSchema.parse({ email: false, sms: true });
    expect(prefs.email).toBe(false);
    expect(prefs.sms).toBe(true);
  });

  it("parses overrides", () => {
    const prefs = NotificationPreferencesSchema.parse({
      overrides: { booking_accepted: { email: false } },
    });
    expect(prefs.overrides?.["booking_accepted"]?.email).toBe(false);
  });
});

describe("NOTIFICATION_EVENT_TYPES", () => {
  it("contains at least 20 event types", () => {
    expect(NOTIFICATION_EVENT_TYPES.length).toBeGreaterThanOrEqual(20);
  });

  it("includes core booking and payment types", () => {
    const set = new Set(NOTIFICATION_EVENT_TYPES);
    expect(set.has("booking_accepted")).toBe(true);
    expect(set.has("payout_released")).toBe(true);
    expect(set.has("dispute_resolved")).toBe(true);
    expect(set.has("review_invited")).toBe(true);
  });
  it("includes the U24 commerce event types", () => {
    const set = new Set(NOTIFICATION_EVENT_TYPES);
    expect(set.has("bulk_enquiry_received")).toBe(true);
    expect(set.has("stock_alert_confirmed")).toBe(true);
  });
});
