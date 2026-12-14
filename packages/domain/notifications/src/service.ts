import "server-only";
import type { NotificationPreferences, NotificationSendEvent } from "@servyn/shared";
import type { NotificationChannel, NotificationPayload } from "./schema";

export interface DeliveryTask {
  channel: NotificationChannel;
  payload: NotificationPayload;
  email?: { to: string; subject: string; text: string };
}

type ChannelPrefKey = "email" | "sms" | "push";

function resolveChannelEnabled(
  channel: NotificationChannel,
  prefs: NotificationPreferences,
  overrideForEvent:
    | { email?: boolean | undefined; sms?: boolean | undefined; push?: boolean | undefined }
    | undefined,
): boolean {
  // in_app is always on — it's not a user preference.
  if (channel === "in_app") return true;

  const key: ChannelPrefKey = channel;
  const globalEnabled = prefs[key];
  const overrideVal = overrideForEvent?.[key];
  return overrideVal !== undefined ? overrideVal : globalEnabled;
}

/**
 * Pure preference-resolution service.
 * Given user preferences and a fan-out event, returns the list of
 * channel+payload pairs to deliver. No side effects — Inngest steps do
 * the actual sending.
 */
export function createNotificationsService() {
  return {
    resolveDeliveryTasks(
      prefs: NotificationPreferences,
      event: NotificationSendEvent,
    ): DeliveryTask[] {
      const tasks: DeliveryTask[] = [];
      const override = prefs.overrides?.[event.eventType];

      for (const channel of event.channels) {
        const enabled = resolveChannelEnabled(channel, prefs, override);
        if (!enabled) continue;

        if (channel === "in_app" && event.inApp) {
          tasks.push({
            channel: "in_app",
            payload: {
              title: event.inApp.title,
              body: event.inApp.body,
              url: event.inApp.url,
            },
          });
        } else if (channel === "email" && event.email) {
          tasks.push({
            channel: "email",
            payload: { title: event.email.subject, body: event.email.text },
            email: event.email,
          });
        } else if (channel === "sms") {
          // SMS scaffolded — no payload data in event yet; task only used to
          // route to the SMS step which skips when no credentials are set.
          tasks.push({ channel: "sms", payload: {} });
        } else if (channel === "push") {
          // Push scaffolded — same pattern as SMS.
          tasks.push({ channel: "push", payload: {} });
        }
      }

      return tasks;
    },
  };
}
