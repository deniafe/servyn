import "server-only";
import { eq, getDb, users } from "@servyn/db";
import { createLogger } from "@servyn/observability";
import type { NotificationSendEvent } from "@servyn/shared";
import { z } from "zod/v4";
import { inngest } from "./client";

const logger = createLogger({ service: "web", module: "inngest.policy-update-notify" });

export const PolicyVersionCreatedPayloadSchema = z.object({
  policyVersionId: z.string().min(1),
  versionLabel: z.string().min(1),
  effectiveDate: z.string().min(1),
});

export function buildPolicyUpdateNotificationEvents(
  activeUsers: ReadonlyArray<{ id: string; email: string }>,
  params: { versionLabel: string; effectiveDate: string; appUrl: string },
): Array<{ name: "notification/send"; data: NotificationSendEvent }> {
  const { versionLabel, effectiveDate, appUrl } = params;
  return activeUsers.map((user) => ({
    name: "notification/send" as const,
    data: {
      userId: user.id,
      eventType: "policy_updated",
      channels: ["email", "in_app"],
      email: {
        to: user.email,
        subject: "Important: Servyn's policies have been updated",
        text: [
          `Our cancellation and refund policies have been updated`,
          `(version ${versionLabel}, effective ${effectiveDate}).`,
          `Please sign in to review and accept the updated terms: ${appUrl}`,
        ].join(" "),
      },
      inApp: {
        title: "Policy update",
        body: `Servyn's cancellation and refund policies have been updated. Please review and accept to continue using the platform.`,
        url: "/",
      },
    },
  }));
}

/**
 * policy.update-notify (U31)
 * Triggered when a policy version is created with requireReacceptance: true.
 * Fans out a "policy_updated" notification to every active user.
 */
export const policyUpdateNotify = inngest.createFunction(
  { id: "policy.update-notify" },
  { event: "policy/version.created" },
  async ({ event, step }) => {
    const payload = PolicyVersionCreatedPayloadSchema.safeParse(event.data);
    if (!payload.success) {
      logger.warn("policy.update-notify: invalid event payload, skipping", {
        data: event.data,
      });
      return { skipped: true, reason: "invalid_payload" };
    }

    const { policyVersionId, versionLabel, effectiveDate } = payload.data;

    // Step 1: load all active users
    const activeUsers = await step.run("find-active-users", async () => {
      const db = getDb();
      return db
        .select({ id: users.id, email: users.email })
        .from(users)
        .where(eq(users.status, "active"))
        .limit(500); // MVP: single batch; noted for future pagination
    });

    logger.info("policy.update-notify: notifying users", {
      policyVersionId,
      versionLabel,
      userCount: activeUsers.length,
    });

    if (activeUsers.length === 0) {
      return { notified: 0, policyVersionId };
    }

    // Step 2: fan out notifications via the existing notifications pipeline
    await step.run("send-notifications", async () => {
      const appUrl = process.env["NEXT_PUBLIC_APP_URL"] ?? "https://servyn.co.uk";
      const events = buildPolicyUpdateNotificationEvents(activeUsers, {
        versionLabel,
        effectiveDate,
        appUrl,
      });

      await inngest.send(events);

      logger.info("policy.update-notify: notifications sent", {
        policyVersionId,
        count: events.length,
      });
    });

    return { notified: activeUsers.length, policyVersionId };
  },
);
