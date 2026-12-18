import { z } from "zod/v4";

export const EventDetailsSchema = z.object({
  guestCount: z.number().int().optional(),
  venue: z.string().optional(),
  notes: z.string().optional(),
  addOns: z.array(z.string()).optional(),
  // U13 additions (additive — existing fields stay valid)
  address: z
    .object({
      line1: z.string().min(1).max(200),
      city: z.string().min(1).max(100),
      postcode: z.string().min(2).max(10),
    })
    .optional(),
  selectedAddOns: z
    .array(z.object({ id: z.string().min(1), quantity: z.number().int().min(1).max(99) }))
    .optional(),
  rentalQuantities: z.record(z.string(), z.number().int().min(1).max(99)).optional(),
  deliveryOption: z.enum(["delivery", "collection"]).optional(),
  setUpPackDown: z.string().max(200).optional(),
});
export type EventDetails = z.infer<typeof EventDetailsSchema>;

export const QuoteRequestSchema = z.object({
  description: z.string(),
  serviceId: z.string().optional(),
  preferredDates: z.array(z.string()).optional(),
  guestCount: z.number().int().optional(),
  budget: z.number().int().optional(), // pence
});
export type QuoteRequest = z.infer<typeof QuoteRequestSchema>;

export const QuoteLineSchema = z.object({
  description: z.string(),
  amountMinor: z.number().int().nonnegative(),
});
export const QuoteLinesSchema = z.array(QuoteLineSchema);
export type QuoteLines = z.infer<typeof QuoteLinesSchema>;

export const CancellationRuleSchema = z.object({
  vendorCancelPct: z.number().int().min(0).max(100),
  customerMoreThan48hPct: z.number().int().min(0).max(100),
  customer24to48hPct: z.number().int().min(0).max(100),
  customerLess24hPct: z.number().int().min(0).max(100),
});
export type CancellationRule = z.infer<typeof CancellationRuleSchema>;

export const RefundRuleSchema = z.object({
  noShowRefundPct: z.number().int().min(0).max(100),
});
export type RefundRule = z.infer<typeof RefundRuleSchema>;

export const BookingStatusSchema = z.enum([
  "requested",
  "accepted",
  "declined",
  "confirmed",
  "in_progress",
  "vendor_complete",
  "completed",
  "cancelled",
  "disputed",
  "under_review",
  "refunded",
]);
export type BookingStatus = z.infer<typeof BookingStatusSchema>;

/** Refund reason codes, mirroring the payments module's refunds table CHECK. */
export type RefundReasonCode = "vendor_cancel" | "customer_cancel" | "dispute_resolved" | "admin";

export const BookingEventMetadataSchema = z.object({  reason: z.string().optional(),
  actorNote: z.string().optional(),
  /** ISO datetime proposed for a reschedule (reschedule_proposed events). */
  proposedAt: z.string().optional(),
  /** ISO datetime confirmed for a reschedule (reschedule_confirmed events). */
  confirmedAt: z.string().optional(),
  /** Identifier of the booking this event was created from (rebook). */
  rebookedFrom: z.string().optional(),
  /** Capture channel for payment_captured events (test_mode until U14). */
  capturedVia: z.string().optional(),
  /** Dispute reason for open_dispute events (U15). */
  disputeReason: z.string().optional(),
  /** Release basis recorded when the booking completed (U15). */
  releaseBasis: z.string().optional(),
  /** Auto-release deadline scheduled at mark_complete (U15). */
  autoReleaseAt: z.string().optional(),
  /** Actor role recorded on admin/system overrides. */
  actor: z.enum(["customer", "vendor", "admin", "system"]).optional(),
  /** Admin note recorded on adjust-status / force-cancel. */
  adminNote: z.string().optional(),
  /** Specific action tag (e.g. admin_adjust, admin_force_cancel). */
  action: z.string().optional(),
  /** Target status for admin_adjust. */
  targetStatus: z.string().optional(),
  /** Refund amount in minor units for admin_force_cancel. */
  refundMinor: z.number().int().optional(),
  /** Optional note attached to reschedule proposals. */
  note: z.string().optional(),
  /** Evidence notes attached to no-show reports. */
  evidence: z.string().optional(),
});
export type BookingEventMetadata = z.infer<typeof BookingEventMetadataSchema>;
