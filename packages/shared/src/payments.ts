import { z } from "zod";

// Mirror of PaymentStateSchema in @servyn/domain-payments (kept in sync manually).
// Shared must not import from domain packages (server-only boundary).
const PaymentStateSchema = z.enum([
  "requires_payment",
  "processing",
  "held",
  "releasable",
  "released",
  "refund_pending",
  "refunded",
  "disputed",
  "under_review",
  "error",
]);

const ReleaseBasisSchema = z.enum(["completion_confirm", "auto_48h", "delivery"]);

// ── Connect status ────────────────────────────────────────────────────────────

export const ConnectStatusDtoSchema = z.object({
  connected: z.boolean(),
  chargesEnabled: z.boolean().optional(),
  payoutsEnabled: z.boolean().optional(),
  detailsSubmitted: z.boolean().optional(),
  requirementsCurrentlyDue: z.array(z.string()).optional(),
});
export type ConnectStatusDto = z.infer<typeof ConnectStatusDtoSchema>;

// ── Earnings summary ──────────────────────────────────────────────────────────

export const EarningsSummaryDtoSchema = z.object({
  heldMinor: z.number().int(),
  releasableMinor: z.number().int(),
  releasedMinor: z.number().int(),
  refundedMinor: z.number().int(),
  platformFeesMinor: z.number().int(),
  pendingCount: z.number().int(),
  releasedCount: z.number().int(),
});
export type EarningsSummaryDto = z.infer<typeof EarningsSummaryDtoSchema>;

// ── Transaction item ──────────────────────────────────────────────────────────

export const TransactionItemDtoSchema = z.object({
  id: z.string(),
  bookingId: z.string().nullable(),
  serviceTitle: z.string().nullable(),
  amountMinor: z.number().int(),
  vendorShareMinor: z.number().int(),
  platformFeeMinor: z.number().int(),
  state: PaymentStateSchema,
  heldAt: z.string().nullable(), // ISO
  releasedAt: z.string().nullable(), // ISO
  releaseBasis: ReleaseBasisSchema.nullable(),
  /** U15: ISO auto-release deadline for held payments (null otherwise). */
  autoReleaseAt: z.string().nullable(),
});
export type TransactionItemDto = z.infer<typeof TransactionItemDtoSchema>;

export type EarningsResponse = {
  ok: true;
  data: { summary: EarningsSummaryDto; transactions: TransactionItemDto[]; nextCursor: string | null };
} | { ok: false; error: { code: string; message: string } };
