import "server-only";
import { z } from "zod";
import { isValidIsoDate } from "@servyn/shared";
import { invalidateSlotsForVendor } from "@/lib/slots-cache";
import { inngest } from "./client";

const InvalidateSlotsPayloadSchema = z.object({
  vendorId: z.string().min(1),
  dates: z.array(z.string().refine(isValidIsoDate, "must be YYYY-MM-DD")).min(1),
});

/**
 * Inngest function: availability.invalidate-slots
 *
 * Listens for three events that require the slot cache to be cleared:
 *   - booking/created    — a new booking occupies previously free slots
 *   - booking/cancelled  — a cancelled booking frees up slots
 *   - availability/changed — vendor edited their rules or exceptions (U12 emits this)
 *
 * NOTE: This function only defines and registers the event handler.
 * Event emission is the responsibility of:
 *   - U12 (vendor calendar) for `availability/changed`
 *   - U13 (booking flow) for `booking/created` and `booking/cancelled`
 *
 * Expected event payload: { vendorId: string; dates: string[] }
 * `dates` should be the ISO date strings (YYYY-MM-DD) whose cached slots
 * are affected. Callers should pass only the dates that changed, not the
 * full vendor history.
 */
export const invalidateSlots = inngest.createFunction(
  { id: "availability.invalidate-slots" },
  [
    { event: "booking/created" },
    { event: "booking/cancelled" },
    { event: "booking/rescheduled" },
    { event: "availability/changed" },
  ],
  async ({ event, step }) => {
    const parsed = InvalidateSlotsPayloadSchema.safeParse(event.data);
    if (!parsed.success) {
      return { skipped: true, reason: "invalid_payload" };
    }

    const { vendorId, dates } = parsed.data;

    await step.run("invalidate-upstash-slots", async () => {
      await invalidateSlotsForVendor(vendorId, dates);
    });

    return { invalidated: true, vendorId, dates };
  },
);
