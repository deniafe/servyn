import { z } from "zod";

// ── Vendor Booking Item DTO (U22) ─────────────────────────────────────────────
// Used by GET /api/v1/vendor/bookings and VendorBookingsClient.
// Customer name is always "First L." — never full surname (privacy rule).

export const VendorBookingItemDtoSchema = z.object({
  id: z.string(),
  status: z.string(),
  serviceTitle: z.string(),
  /** First name + last initial only — e.g. "Sarah M." */
  customerName: z.string(),
  scheduledAtIso: z.string(),
  durationMinutes: z.number().int(),
  grossMinor: z.number().int(),
  platformFeeMinor: z.number().int(),
  vendorShareMinor: z.number().int(),
  paymentState: z.string().nullable(),
  autoReleaseAtIso: z.string().nullable(),
  notes: z.string().nullable(),
  conversationId: z.string().nullable(),
  hasChildcareDetails: z.boolean(),
  disputeId: z.string().nullable(),
});

export type VendorBookingItemDto = z.infer<typeof VendorBookingItemDtoSchema>;

export type VendorBookingsResponse =
  | { ok: true; data: { bookings: VendorBookingItemDto[]; nextCursor: string | null } }
  | { ok: false; error: { code: string; message: string } };
