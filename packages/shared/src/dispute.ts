import { z } from "zod";

// ── Re-export enum schemas so shared consumers don't depend on domain packages ─

export const DisputeReasonSchema = z.enum([
  "service_not_delivered",
  "quality_issue",
  "no_show",
  "unauthorised_charge",
  "other",
]);
export type DisputeReason = z.infer<typeof DisputeReasonSchema>;

export const DisputeStateSchema = z.enum([
  "open",
  "under_review",
  "resolved_customer",
  "resolved_vendor",
  "closed",
]);
export type DisputeState = z.infer<typeof DisputeStateSchema>;

export const EvidenceKindSchema = z.enum(["image", "document", "text", "video"]);
export type EvidenceKind = z.infer<typeof EvidenceKindSchema>;

// ── DTOs ──────────────────────────────────────────────────────────────────────

export const DisputeListItemSchema = z.object({
  id: z.string(),
  bookingId: z.string(),
  reason: DisputeReasonSchema,
  description: z.string(),
  state: DisputeStateSchema,
  openedAt: z.string().datetime(),
  resolvedAt: z.string().datetime().nullable(),
  serviceTitle: z.string(),
  vendorName: z.string(),
  customerName: z.string(),
  amountMinor: z.number().int(),
  paymentState: z.string().nullable(),
  reasonCode: z.string().nullable(),
  adminNote: z.string().nullable(),
  refundMinor: z.number().int().nullable(),
  transferMinor: z.number().int().nullable(),
});
export type DisputeListItem = z.infer<typeof DisputeListItemSchema>;

export const SubmitEvidenceSchema = z.object({
  disputeId: z.string().min(1),
  kind: EvidenceKindSchema,
  body: z.string().max(5000).optional(),
  objectKey: z.string().optional(),
});
export type SubmitEvidenceInput = z.infer<typeof SubmitEvidenceSchema>;

export const WithdrawDisputeSchema = z.object({
  disputeId: z.string().min(1),
});
export type WithdrawDisputeInput = z.infer<typeof WithdrawDisputeSchema>;

export const AdminResolveSchema = z.object({
  outcome: z.enum(["vendor_favour", "customer_favour", "partial"]),
  refundMinor: z.number().int().min(1).optional(),
  reasonCode: z.string().min(1),
  adminNote: z.string().max(2000).optional(),
});
export type AdminResolveInput = z.infer<typeof AdminResolveSchema>;
