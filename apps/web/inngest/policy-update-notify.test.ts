/**
 * U31: policy.update-notify Inngest function — unit tests
 *
 * Imports the real schema and event-builder helper from policy-update-notify.ts
 * and validates every emitted payload against NotificationSendEventSchema.
 */
import { describe, it, expect, vi } from "vitest";
import { NotificationSendEventSchema } from "@servyn/shared";

vi.mock("server-only", () => ({}));

import {
  PolicyVersionCreatedPayloadSchema,
  buildPolicyUpdateNotificationEvents,
} from "./policy-update-notify";

function makeActiveUser(id: string, email: string) {
  return { id, email };
}

describe("PolicyVersionCreatedPayloadSchema", () => {
  it("accepts a valid payload", () => {
    const result = PolicyVersionCreatedPayloadSchema.safeParse({
      policyVersionId: "01JPOLICY001",
      versionLabel: "v1.1.0",
      effectiveDate: "2027-03-01",
    });
    expect(result.success).toBe(true);
  });

  it("rejects a payload missing effectiveDate", () => {
    const result = PolicyVersionCreatedPayloadSchema.safeParse({
      policyVersionId: "01JPOLICY001",
      versionLabel: "v1.1.0",
    });
    expect(result.success).toBe(false);
  });

  it("rejects empty strings for policyVersionId, versionLabel, or effectiveDate", () => {
    expect(
      PolicyVersionCreatedPayloadSchema.safeParse({
        policyVersionId: "",
        versionLabel: "v1.1.0",
        effectiveDate: "2027-03-01",
      }).success,
    ).toBe(false);
    expect(
      PolicyVersionCreatedPayloadSchema.safeParse({
        policyVersionId: "01JPOLICY001",
        versionLabel: "",
        effectiveDate: "2027-03-01",
      }).success,
    ).toBe(false);
    expect(
      PolicyVersionCreatedPayloadSchema.safeParse({
        policyVersionId: "01JPOLICY001",
        versionLabel: "v1.1.0",
        effectiveDate: "",
      }).success,
    ).toBe(false);
  });
});

describe("buildPolicyUpdateNotificationEvents", () => {
  const params = {
    versionLabel: "v2.0.0",
    effectiveDate: "2027-03-01",
    appUrl: "https://servyn.co.uk",
  };

  it("produces one notification/send event per active user", () => {
    const users = [
      makeActiveUser("01JUSER001", "alice@example.com"),
      makeActiveUser("01JUSER002", "bob@example.com"),
    ];
    const events = buildPolicyUpdateNotificationEvents(users, params);
    expect(events).toHaveLength(2);
    expect(events[0]?.name).toBe("notification/send");
    expect(events[1]?.name).toBe("notification/send");
  });

  it("sets eventType to policy_updated and channels to email + in_app", () => {
    const users = [makeActiveUser("01JUSER001", "alice@example.com")];
    const events = buildPolicyUpdateNotificationEvents(users, params);
    expect(events[0]?.data.eventType).toBe("policy_updated");
    expect(events[0]?.data.channels).toEqual(["email", "in_app"]);
  });

  it("validates every generated event against NotificationSendEventSchema", () => {
    const users = [
      makeActiveUser("01JUSER001", "alice@example.com"),
      makeActiveUser("01JUSER002", "bob@example.com"),
    ];
    const events = buildPolicyUpdateNotificationEvents(users, params);
    for (const event of events) {
      const parsed = NotificationSendEventSchema.safeParse(event.data);
      expect(parsed.success).toBe(true);
    }
  });

  it("includes the version label, effective date, and appUrl in the email text", () => {
    const users = [makeActiveUser("01JUSER001", "alice@example.com")];
    const events = buildPolicyUpdateNotificationEvents(users, params);
    const text = events[0]?.data.email?.text ?? "";
    expect(text).toContain("v2.0.0");
    expect(text).toContain("2027-03-01");
    expect(text).toContain("https://servyn.co.uk");
  });

  it("sets email subject and inApp.url correctly", () => {
    const users = [makeActiveUser("01JUSER001", "alice@example.com")];
    const events = buildPolicyUpdateNotificationEvents(users, params);
    expect(events[0]?.data.email?.subject).toBe(
      "Important: Servyn's policies have been updated",
    );
    expect(events[0]?.data.inApp?.url).toBe("/");
  });

  it("routes each notification to the correct userId without leaking email", () => {
    const users = [
      makeActiveUser("01JUSER001", "alice@example.com"),
      makeActiveUser("01JUSER002", "bob@example.com"),
    ];
    const events = buildPolicyUpdateNotificationEvents(users, params);
    expect(events[0]?.data.userId).toBe("01JUSER001");
    expect(events[1]?.data.userId).toBe("01JUSER002");
    expect(events[0]?.data.userId).not.toContain("@");
  });

  it("produces no events when user list is empty", () => {
    const events = buildPolicyUpdateNotificationEvents([], params);
    expect(events).toHaveLength(0);
  });
});
