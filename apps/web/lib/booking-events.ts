import "server-only";
import { createLogger } from "@servyn/observability";
import { inngest } from "@/inngest/client";

const logger = createLogger({ service: "web", module: "booking.events" });

// ── Event types ───────────────────────────────────────────────────────────────

type SlotEvent = {
  name: "booking/created" | "booking/cancelled" | "booking/rescheduled";
  data: { vendorId: string; dates: string[] };
};

type VendorCompletedEvent = {
  name: "booking/vendor-completed";
  data: {
    bookingId: string;
    vendorId: string;
    customerId: string;
    /** ISO timestamp when the 48h timer should fire (set by the server). */
    autoReleaseAt: string;
  };
};

type BookingDisputedEvent = {
  name: "booking/disputed";
  data: { bookingId: string; vendorId: string };
};

type DisputeOpenedEvent = {
  name: "dispute/opened";
  data: { disputeId: string; bookingId: string };
};

type DisputeResolvedEvent = {
  name: "dispute/resolved";
  data: { disputeId: string; bookingId: string; outcome: string };
};

type PaymentReleasedEvent = {
  name: "payments/released";
  data: { bookingId: string; paymentId: string };
};

type BookingCompletedEvent = {
  name: "booking/completed";
  data: {
    bookingId: string;
    customerId: string;
    vendorId: string;
    serviceTitle: string;
  };
};

type BookingEvent = SlotEvent | VendorCompletedEvent | BookingDisputedEvent | DisputeOpenedEvent | DisputeResolvedEvent | PaymentReleasedEvent | BookingCompletedEvent;

// ── Helpers ───────────────────────────────────────────────────────────────────

/**
 * Emit a booking lifecycle event. Never throws — a failed emit must not fail
 * the caller's action. Errors are logged at warn level.
 */
export async function emitBookingEvent(
  name: SlotEvent["name"],
  data: SlotEvent["data"],
): Promise<void>;
export async function emitBookingEvent(
  name: "booking/vendor-completed",
  data: VendorCompletedEvent["data"],
): Promise<void>;
export async function emitBookingEvent(
  name: "booking/disputed",
  data: BookingDisputedEvent["data"],
): Promise<void>;
export async function emitBookingEvent(
  name: "dispute/opened",
  data: DisputeOpenedEvent["data"],
): Promise<void>;
export async function emitBookingEvent(
  name: "dispute/resolved",
  data: DisputeResolvedEvent["data"],
): Promise<void>;
export async function emitBookingEvent(
  name: "payments/released",
  data: PaymentReleasedEvent["data"],
): Promise<void>;
export async function emitBookingEvent(
  name: "booking/completed",
  data: BookingCompletedEvent["data"],
): Promise<void>;
export async function emitBookingEvent(
  name: BookingEvent["name"],
  data: BookingEvent["data"],
): Promise<void> {
  // Slot events have a dates array — skip empty lists.
  if ("dates" in data && data.dates.length === 0) {
    return;
  }
  try {
    await inngest.send({ name, data });
  } catch (err) {
    logger.warn(`failed to send ${name} event`, {
      error: err instanceof Error ? err.message : String(err),
    });
  }
}
