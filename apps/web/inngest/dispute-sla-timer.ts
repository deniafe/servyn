import "server-only";
import * as Sentry from "@sentry/nextjs";
import { z } from "zod/v4";
import { asDisputeId } from "@servyn/core";
import { getDb } from "@servyn/db";
import { createDisputesRepository } from "@servyn/domain-disputes";
import { createLogger } from "@servyn/observability";
import { inngest } from "./client";

const logger = createLogger({ service: "web", module: "inngest.dispute-sla-timer" });

const DisputeOpenedPayloadSchema = z.object({
  disputeId: z.string().min(1),
  bookingId: z.string().min(1),
});

/**
 * Inngest function: dispute.sla-timer (U16, spec 16.md Decision 4).
 *
 * Triggered when a customer opens a dispute. If the dispute is still in
 * state "open" after 48 hours (the same window as the auto-release), it is
 * automatically escalated to "under_review" so an admin is alerted.
 *
 * cancelOn: ["dispute/resolved"] — cancelled once an admin resolves the case.
 */
export const disputeSlaTimer = inngest.createFunction(
  {
    id: "dispute.sla-timer",
    cancelOn: [{ event: "dispute/resolved", match: "data.disputeId" }],
  },
  { event: "dispute/opened" },
  async ({ event, step }) => {
    const parsed = DisputeOpenedPayloadSchema.safeParse(event.data);
    if (!parsed.success) {
      logger.warn("dispute-sla-timer received invalid payload", { eventId: event.id });
      return { skipped: true, reason: "invalid_payload" };
    }
    const { disputeId, bookingId } = parsed.data;

    // Sleep for 48h (or the env override if in dev/test mode)
    const slaDurationMs = resolveSlaDuration();
    await step.sleep("wait-sla-window", slaDurationMs);

    return step.run("escalate-if-unresolved", async () => {
      const db = getDb();
      const disputeRepo = createDisputesRepository(db);
      const dispute = await disputeRepo.findDisputeById(asDisputeId(disputeId));

      if (!dispute) {
        logger.warn("dispute-sla-timer: dispute not found", { disputeId });
        return { escalated: false, reason: "not_found" };
      }

      if (dispute.state !== "open") {
        // Already escalated, resolved, or closed by other means
        logger.info("dispute-sla-timer: dispute no longer open, skipping", {
          disputeId,
          state: dispute.state,
        });
        return { escalated: false, reason: dispute.state };
      }

      // Escalate open → under_review
      await disputeRepo.updateDisputeState(asDisputeId(disputeId), "under_review");

      logger.warn("dispute_sla_breached", { disputeId, bookingId });
      Sentry.captureMessage("dispute_sla_breached", {
        level: "warning",
        extra: { disputeId, bookingId },
      });
      return { escalated: true, disputeId, bookingId };
    });
  },
);

/**
 * Returns the SLA sleep duration. In production always 48h.
 * In dev/test, `SERVYN_DISPUTE_SLA_MS` can shorten it.
 */
function resolveSlaDuration(): number {
  const fortyEightHours = 48 * 60 * 60 * 1000;
  if (process.env.NODE_ENV === "production") {
    return fortyEightHours;
  }
  const override = process.env.SERVYN_DISPUTE_SLA_MS;
  if (override) {
    const ms = parseInt(override, 10);
    if (!isNaN(ms) && ms > 0) return ms;
  }
  return fortyEightHours;
}
