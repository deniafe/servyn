import "server-only";
import { asUserId } from "@servyn/core";
import { getDb } from "@servyn/db";
import { createNotificationsRepository, createNotificationsService } from "@servyn/domain-notifications";
import { NotificationSendEventSchema, NotificationPreferencesSchema } from "@servyn/shared";
import { createIdentityRepository } from "@servyn/domain-identity";
import { createLogger } from "@servyn/observability";
import { sendEmail } from "@/lib/email";
import { inngest } from "./client";

const logger = createLogger({ service: "web", module: "inngest.notifications-fan-out" });

/**
 * Inngest function: notifications.fan-out (U19)
 *
 * Triggered by `notification/send`. Resolves per-user channel preferences,
 * inserts an in-app notification row, sends the email via Resend, and stubs
 * SMS/push (scaffolded — skipped when no credentials are present).
 *
 * This function never blocks a money transition — it is always fire-and-forget
 * from the calling Inngest function.
 */
export const notificationsFanOut = inngest.createFunction(
  { id: "notifications.fan-out" },
  { event: "notification/send" },
  async ({ event, step }) => {
    const parsed = NotificationSendEventSchema.safeParse(event.data);
    if (!parsed.success) {
      logger.warn("notifications.fan-out received invalid payload", {
        eventId: event.id,
        issues: parsed.error.issues.map((i) => i.message),
      });
      return { skipped: true, reason: "invalid_payload" };
    }

    const payload = parsed.data;

    // Dedicated internal admin alert path for safeguarding reports (U21):
    // Bypasses reporter notification preferences and never inserts an in-app row
    // or leaks report details in the email body.
    if (payload.eventType === "safeguarding_report_received") {
      const appUrl = process.env["NEXT_PUBLIC_APP_URL"] ?? "https://servyn.co.uk";
      const to =
        payload.email?.to ??
        process.env["SERVYN_SAFETY_ALERT_EMAIL"] ??
        "safety@servyn.co.uk";
      const sent = await step.run("send-safeguarding-admin-alert", async () =>
        sendEmail({
          to,
          subject: "New safeguarding report received",
          text: `A new safeguarding report has been received. Log in to review it at ${appUrl}/admin/safety`,
        }),
      );
      return { delivered: { email: { sent } }, eventType: payload.eventType };
    }

    // Step 1: resolve per-user preferences.
    const resolveResult = await step.run("resolve-prefs", async () => {
      const db = getDb();
      const identityRepo = createIdentityRepository(db);
      const user = await identityRepo.findUserById(asUserId(payload.userId));
      if (!user) {
        logger.warn("notifications.fan-out: user not found, skipping delivery", {
          userId: payload.userId,
          eventType: payload.eventType,
        });
        return { userFound: false as const, tasks: [] as ReturnType<ReturnType<typeof createNotificationsService>["resolveDeliveryTasks"]> };
      }
      const prefs = NotificationPreferencesSchema.parse(user.notificationPreferences ?? {});
      const service = createNotificationsService();
      return { userFound: true as const, tasks: service.resolveDeliveryTasks(prefs, payload) };
    });

    if (!resolveResult.userFound) {
      return { skipped: true, reason: "user_not_found" };
    }

    const tasks = resolveResult.tasks;

    const results: Record<string, unknown> = {};

    // Step 2: insert in-app notification row.
    const inAppTask = tasks.find((t) => t.channel === "in_app");
    if (inAppTask) {
      await step.run("insert-in-app", async () => {
        const db = getDb();
        const notifsRepo = createNotificationsRepository(db);
        const notification = await notifsRepo.insertNotification({
          userId: payload.userId,
          channel: "in_app",
          type: payload.eventType,
          payload: inAppTask.payload,
        });
        results["in_app"] = { inserted: true, id: notification.id };
        return results["in_app"];
      });
    }

    // Step 3: send email via Resend.
    const emailTask = tasks.find((t) => t.channel === "email" && t.email);
    if (emailTask?.email) {
      const emailData = emailTask.email;
      await step.run("send-email", async () => {
        const sent = await sendEmail(emailData);
        try {
          const db = getDb();
          const notifsRepo = createNotificationsRepository(db);
          await notifsRepo.insertNotification({
            userId: payload.userId,
            channel: "email",
            type: payload.eventType,
            payload: {
              title: emailData.subject,
              data: { deliveryStatus: sent ? "delivered" : "failed" },
            },
          });
        } catch (err) {
          logger.warn("notifications.fan-out: failed to record email delivery log", {
            userId: payload.userId,
            eventType: payload.eventType,
            err: err instanceof Error ? err.message : String(err),
          });
        }
        results["email"] = { sent };
        return results["email"];
      });
    }

    // Step 4: SMS — scaffolded, skips when TWILIO_AUTH_TOKEN is absent.
    const smsTask = tasks.find((t) => t.channel === "sms");
    if (smsTask) {
      await step.run("send-sms", async () => {
        const hasCreds = Boolean(process.env["TWILIO_AUTH_TOKEN"]);
        if (!hasCreds) {
          logger.info("sms skipped — TWILIO_AUTH_TOKEN not configured", {
            userId: payload.userId,
            eventType: payload.eventType,
          });
          results["sms"] = { skipped: true, reason: "no_credentials" };
        } else {
          // TODO: wire Twilio/Vonage client here when SMS provider is confirmed.
          logger.info("sms step reached but no implementation yet", {
            userId: payload.userId,
          });
          results["sms"] = { skipped: true, reason: "not_implemented" };
        }
        return results["sms"];
      });
    }

    // Step 5: push — scaffolded, skips when VAPID keys are absent.
    const pushTask = tasks.find((t) => t.channel === "push");
    if (pushTask) {
      await step.run("send-push", async () => {
        const hasVapid = Boolean(process.env["VAPID_PRIVATE_KEY"]);
        if (!hasVapid) {
          logger.info("push skipped — VAPID_PRIVATE_KEY not configured", {
            userId: payload.userId,
            eventType: payload.eventType,
          });
          results["push"] = { skipped: true, reason: "no_credentials" };
        } else {
          logger.info("push step reached but no implementation yet", {
            userId: payload.userId,
          });
          results["push"] = { skipped: true, reason: "not_implemented" };
        }
        return results["push"];
      });
    }

    return { delivered: results, userId: payload.userId, eventType: payload.eventType };
  },
);
