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

// ── Vendor Statement DTO (U22) ────────────────────────────────────────────────
// One row per calendar month in which the vendor had at least one released payment.

export const VendorStatementDtoSchema = z.object({
  periodLabel: z.string(),       // e.g. "December 2026"
  periodFrom: z.string(),        // ISO date (first day of month)
  periodTo: z.string(),          // ISO date (last day of month)
  releasedMinor: z.number().int(),
  platformFeesMinor: z.number().int(),
  netVendorMinor: z.number().int(),
  bookingCount: z.number().int(),
});
export type VendorStatementDto = z.infer<typeof VendorStatementDtoSchema>;

export type VendorStatementsResponse =
  | { ok: true; data: { statements: VendorStatementDto[] } }
  | { ok: false; error: { code: string; message: string } };

// ── Export Job DTO (U22) ──────────────────────────────────────────────────────

export const ExportJobDtoSchema = z.object({
  id: z.string(),
  kind: z.enum(["transactions", "bookings", "tax_summary"]),
  format: z.enum(["csv", "pdf"]),
  state: z.enum(["pending", "processing", "completed", "failed"]),
  rangeFrom: z.string(),   // ISO
  rangeTo: z.string(),     // ISO
  createdAt: z.string(),   // ISO
});
export type ExportJobDto = z.infer<typeof ExportJobDtoSchema>;

export type ExportJobsResponse =
  | { ok: true; data: { exports: ExportJobDto[] } }
  | { ok: false; error: { code: string; message: string } };

export type CreateExportResponse =
  | { ok: true; data: { exportJobId: string } }
  | { ok: false; error: { code: string; message: string } };
