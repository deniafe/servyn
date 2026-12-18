import { z } from "zod/v4";

// ── Primitives ────────────────────────────────────────────────────────────────

export const isoDateTimeSchema = z
  .string()
  .regex(
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{3})?Z$/,
    "Must be an ISO datetime string",
  );

export const idStringSchema = z.string().min(1).max(64);

export const EventDetailsDtoSchema = z.object({
  guestCount: z.number().int().min(1).max(10000).optional(),
  venue: z.string().max(200).optional(),
  notes: z.string().max(2000).optional(),
  address: z
    .object({
      line1: z.string().min(1).max(200),
      city: z.string().min(1).max(100),
      postcode: z
        .string()
        .min(2)
        .max(10)
        .regex(/^[A-Za-z0-9][A-Za-z0-9\s]*[A-Za-z0-9]$/, "Enter a valid UK postcode"),
    })
    .optional(),
  selectedAddOns: z
    .array(
      z.object({
        id: idStringSchema,
        quantity: z.number().int().min(1).max(99),
      }),
    )
    .max(10)
    .optional(),
  rentalQuantities: z.record(z.string(), z.number().int().min(1).max(99)).optional(),
  deliveryOption: z.enum(["delivery", "collection"]).optional(),
  setUpPackDown: z.string().max(200).optional(),
});
export type EventDetailsDto = z.infer<typeof EventDetailsDtoSchema>;

// ── POST /api/v1/bookings ────────────────────────────────────────────────────

export const CreateBookingSchema = z.object({
  serviceId: idStringSchema,
  scheduledAt: isoDateTimeSchema,
  selectedAddOns: z
    .array(
      z.object({
        id: idStringSchema,
        quantity: z.number().int().min(1).max(99),
      }),
    )
    .max(10)
    .default([]),
  eventDetails: EventDetailsDtoSchema.optional(),
  // U21: populated only for enhanced-tier (childcare) services; validated server-side
  childcareDetails: z.unknown().optional(),
});
export type CreateBookingInput = z.infer<typeof CreateBookingSchema>;

// ── POST /api/v1/bookings/{id} (action union) ─────────────────────────────────

export const BookingActionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("vendor_accept") }),
  z.object({ action: z.literal("vendor_decline"), reason: z.string().max(500).optional() }),
  z.object({ action: z.literal("customer_cancel") }),
  z.object({ action: z.literal("vendor_cancel"), reason: z.string().max(500).optional() }),
  z.object({ action: z.literal("start_service") }),
  z.object({ action: z.literal("mark_complete") }),
  z.object({ action: z.literal("customer_confirm_complete") }),
  z.object({
    action: z.literal("open_dispute"),
    reason: z.enum([
      "service_not_delivered",
      "quality_issue",
      "no_show",
      "unauthorised_charge",
      "other",
    ]),
    description: z.string().min(1).max(2000),
  }),
  z.object({ action: z.literal("no_show"), evidence: z.string().max(2000).optional() }),
  z.object({
    action: z.literal("reschedule_propose"),
    proposedAt: isoDateTimeSchema,
    note: z.string().max(500).optional(),
  }),
  z.object({ action: z.literal("reschedule_confirm"), newScheduledAt: isoDateTimeSchema }),
]);
export type BookingActionInput = z.infer<typeof BookingActionSchema>;

// ── Quotes ────────────────────────────────────────────────────────────────────

export const QuoteRequestDtoSchema = z.object({
  description: z.string().min(10).max(2000),
  preferredDates: z.array(z.string().regex(/^\d{4}-\d{2}-\d{2}$/)).max(5).optional(),
  guestCount: z.number().int().min(1).max(10000).optional(),
  /** Budget in whole pounds (converted to pence server-side). */
  budgetPounds: z.number().int().min(0).max(100000).optional(),
});
export type QuoteRequestDto = z.infer<typeof QuoteRequestDtoSchema>;

export const QuoteCreateSchema = z.object({
  vendorSlug: z.string().min(1).max(120),
  serviceId: idStringSchema.optional(),
  request: QuoteRequestDtoSchema,
});
export type QuoteCreateInput = z.infer<typeof QuoteCreateSchema>;

export const QuoteLineDtoSchema = z.object({
  description: z.string().min(1).max(200),
  amountPounds: z.number().int().min(0).max(100000),
});
export const QuoteBuildSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("build"),
    lines: z.array(QuoteLineDtoSchema).min(1).max(20),
  }),
  z.object({
    kind: z.literal("decline"),
    reason: z.string().max(500).optional(),
  }),
]);
export type QuoteBuildInput = z.infer<typeof QuoteBuildSchema>;

// ── Fee model (customer-facing breakdown DTO) ────────────────────────────────

export const FeeBreakdownDtoSchema = z.object({
  model: z.enum(["on_top", "taken_out"]),
  servicePriceMinor: z.number().int().nonnegative(),
  addOnsMinor: z.number().int().nonnegative(),
  grossMinor: z.number().int().nonnegative(),
  platformFeeMinor: z.number().int().nonnegative(),
  customerTotalMinor: z.number().int().nonnegative(),
  vendorShareMinor: z.number().int().nonnegative(),
});
export type FeeBreakdownDto = z.infer<typeof FeeBreakdownDtoSchema>;
