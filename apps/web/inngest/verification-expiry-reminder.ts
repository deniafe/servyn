import "server-only";
import { and, eq, getDb, isNotNull, lte } from "@servyn/db";
import { verifications, vendorProfiles, users } from "@servyn/db";
import { createLogger } from "@servyn/observability";
import { inngest } from "./client";

const logger = createLogger({
  service: "web",
  module: "inngest.verification-expiry-reminder",
});
const WARN_DAYS = 30;

export const verificationExpiryReminder = inngest.createFunction(
  { id: "verification.expiry-reminder" },
  [
    { cron: "0 9 * * *" }, // daily at 09:00 UTC
    { event: "verification/expiry-check" },
  ],
  async ({ step }) => {
    const expiringSoon = await step.run("find-expiring-verifications", async () => {
      const db = getDb();
      const now = new Date();
      const cutoff = new Date(now.getTime() + WARN_DAYS * 24 * 60 * 60 * 1000);

      // Find verified verifications expiring within WARN_DAYS
      const rows = await db
        .select({
          verificationId: verifications.id,
          vendorId: verifications.vendorId,
          kind: verifications.kind,
          expiresOnMs: verifications.expiresOn,
          vendorEmail: users.email,
          businessName: vendorProfiles.businessName,
          vendorUserId: vendorProfiles.userId,
        })
        .from(verifications)
        .innerJoin(vendorProfiles, eq(verifications.vendorId, vendorProfiles.id))
        .innerJoin(users, eq(vendorProfiles.userId, users.id))
        .where(
          and(
            eq(verifications.state, "verified"),
            isNotNull(verifications.expiresOn),
            lte(verifications.expiresOn, cutoff),
          ),
        )
        .limit(500);

      // Filter to documents not yet expired (expiresOn > now) and serialize for step return
      return rows
        .filter((r) => r.expiresOnMs !== null && r.expiresOnMs > now)
        .map((r) => ({
          verificationId: r.verificationId,
          vendorId: r.vendorId,
          kind: r.kind,
          expiresOnIso: (r.expiresOnMs as Date).toISOString(),
          vendorEmail: r.vendorEmail,
          businessName: r.businessName,
          vendorUserId: r.vendorUserId,
        }));
    });

    if (expiringSoon.length === 0) {
      return { notified: 0 };
    }

    // Group by vendorId — emit one notification per vendor (AD-N7)
    const byVendor = new Map<
      string,
      {
        userId: string;
        email: string;
        businessName: string;
        kinds: string[];
        earliestExpiryIso: string;
      }
    >();

    for (const row of expiringSoon) {
      const existing = byVendor.get(row.vendorId);
      if (existing) {
        existing.kinds.push(row.kind);
        if (row.expiresOnIso < existing.earliestExpiryIso) {
          existing.earliestExpiryIso = row.expiresOnIso;
        }
      } else {
        byVendor.set(row.vendorId, {
          userId: row.vendorUserId, // users.id — not vendorProfiles.id (AD-N9)
          email: row.vendorEmail,
          businessName: row.businessName,
          kinds: [row.kind],
          earliestExpiryIso: row.expiresOnIso,
        });
      }
    }

    let notified = 0;
    for (const [vendorId, info] of byVendor) {
      try {
        await step.run(`notify-vendor-${vendorId}`, async () => {
          const expiryDate = new Date(info.earliestExpiryIso).toLocaleDateString("en-GB");
          await inngest.send({
            name: "notification/send",
            data: {
              userId: info.userId, // users.id, not vendorProfiles.id (AD-N9)
              eventType: "verification_expiry_warning",
              channels: ["email", "in_app"],
              email: {
                to: info.email,
                subject: `Action needed: Verification document expiring soon — ${info.businessName}`,
                text: [
                  `Hi ${info.businessName},`,
                  "",
                  `One or more of your verification documents will expire within ${WARN_DAYS} days:`,
                  info.kinds.map((k) => `  • ${k}`).join("\n"),
                  "",
                  `Earliest expiry: ${expiryDate}`,
                  "",
                  "Please upload a renewed document at: https://servyn.co.uk/vendor/verification",
                  "",
                  "Documents must be current for your listings to remain active.",
                  "",
                  "— The Servyn team",
                ].join("\n"),
              },
              inApp: {
                title: "Verification document expiring soon",
                body: `${info.kinds.join(", ")} document${info.kinds.length > 1 ? "s" : ""} expire${info.kinds.length > 1 ? "" : "s"} within ${WARN_DAYS} days`,
                url: "/vendor/verification",
              },
            },
          });
        });
        notified++;
      } catch (err) {
        logger.error("Failed to send expiry notification", {
          vendorId,
          err: err instanceof Error ? err.message : String(err),
        });
      }
    }

    return { notified };
  },
);
