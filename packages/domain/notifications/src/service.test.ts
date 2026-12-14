import { describe, it, expect } from "vitest";
import { createNotificationsService } from "./service";
import type { NotificationPreferences, NotificationSendEvent } from "@servyn/shared";

const baseEvent: NotificationSendEvent = {
  userId: "user-1",
  eventType: "booking_accepted",
  channels: ["email", "in_app"],
  email: { to: "test@example.com", subject: "Subject", text: "Body" },
  inApp: { title: "Title", body: "Body", url: "/bookings/1" },
};

const defaultPrefs: NotificationPreferences = {
  email: true,
  sms: false,
  push: false,
  overrides: {},
};

describe("createNotificationsService.resolveDeliveryTasks", () => {
  const service = createNotificationsService();
  const resolveDeliveryTasks = (prefs: NotificationPreferences, event: NotificationSendEvent) =>
    service.resolveDeliveryTasks(prefs, event);

  it("includes channels that are enabled and have payload data", () => {
    const tasks = resolveDeliveryTasks(defaultPrefs, baseEvent);
    const channels = tasks.map((t) => t.channel);
    expect(channels).toContain("email");
    expect(channels).toContain("in_app");
    expect(channels).not.toContain("sms");
    expect(channels).not.toContain("push");
  });

  it("excludes email when global email is false", () => {
    const prefs: NotificationPreferences = { ...defaultPrefs, email: false };
    const tasks = resolveDeliveryTasks(prefs, baseEvent);
    expect(tasks.map((t) => t.channel)).not.toContain("email");
  });

  it("per-event-type override wins over global channel pref (disable)", () => {
    const prefs: NotificationPreferences = {
      ...defaultPrefs,
      email: true,
      overrides: { booking_accepted: { email: false } },
    };
    const tasks = resolveDeliveryTasks(prefs, baseEvent);
    expect(tasks.map((t) => t.channel)).not.toContain("email");
  });

  it("per-event-type override wins over global channel pref (enable)", () => {
    const prefs: NotificationPreferences = {
      ...defaultPrefs,
      email: false,
      overrides: { booking_accepted: { email: true } },
    };
    const tasks = resolveDeliveryTasks(prefs, baseEvent);
    expect(tasks.map((t) => t.channel)).toContain("email");
  });

  it("excludes channel when payload data is missing", () => {
    const eventNoEmail: NotificationSendEvent = {
      ...baseEvent,
      channels: ["email", "in_app"],
      email: undefined,
    };
    const tasks = resolveDeliveryTasks(defaultPrefs, eventNoEmail);
    expect(tasks.map((t) => t.channel)).not.toContain("email");
  });

  it("includes sms task when sms is enabled", () => {
    const prefs: NotificationPreferences = { ...defaultPrefs, sms: true };
    const event: NotificationSendEvent = { ...baseEvent, channels: ["sms"] };
    const tasks = resolveDeliveryTasks(prefs, event);
    expect(tasks.map((t) => t.channel)).toContain("sms");
  });

  it("returns empty array when all channels are disabled and no in_app channel requested", () => {
    const prefs: NotificationPreferences = {
      email: false,
      sms: false,
      push: false,
      overrides: {},
    };
    // in_app is always enabled, so exclude it from channels to get an empty result.
    const eventNoInApp: NotificationSendEvent = {
      ...baseEvent,
      channels: ["email"],
    };
    const tasks = resolveDeliveryTasks(prefs, eventNoInApp);
    expect(tasks).toHaveLength(0);
  });

  it("returns empty array when channels list is empty", () => {
    const event: NotificationSendEvent = { ...baseEvent, channels: [] };
    const tasks = resolveDeliveryTasks(defaultPrefs, event);
    expect(tasks).toHaveLength(0);
  });
});
