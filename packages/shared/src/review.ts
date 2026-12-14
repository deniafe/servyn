import { z } from "zod";

// ─── Submit review ────────────────────────────────────────────────────────────

/** Booking-path review schema (unchanged — backward compatible). */
export const SubmitBookingReviewSchema = z.object({
  bookingId: z.string().min(1),
  rating: z.number().int().min(1).max(5),
  body: z.string().trim().max(2000).optional(),
});
export type SubmitBookingReviewDto = z.infer<typeof SubmitBookingReviewSchema>;

/** Order-path review schema (U27). */
export const SubmitOrderReviewSchema = z.object({
  orderId: z.string().min(1),
  rating: z.number().int().min(1).max(5),
  body: z.string().trim().max(2000).optional(),
});
export type SubmitOrderReviewDto = z.infer<typeof SubmitOrderReviewSchema>;

/** Alias kept for backward compatibility — same as booking variant. */
export const SubmitReviewSchema = SubmitBookingReviewSchema;
export type SubmitReviewDto = SubmitBookingReviewDto;

// ─── Vendor reply ─────────────────────────────────────────────────────────────
export const VendorReplySchema = z.object({
  reply: z.string().trim().min(1).max(1000),
});
export type VendorReplyDto = z.infer<typeof VendorReplySchema>;

// ─── Report review ────────────────────────────────────────────────────────────
export const REVIEW_REPORT_REASONS = ["fake", "offensive", "spam", "irrelevant", "other"] as const;
export const ReviewReportReasonSchema = z.enum(REVIEW_REPORT_REASONS);
export type ReviewReportReason = z.infer<typeof ReviewReportReasonSchema>;

export const ReportReviewSchema = z.object({
  reason: ReviewReportReasonSchema,
  description: z.string().trim().max(500).optional(),
});
export type ReportReviewDto = z.infer<typeof ReportReviewSchema>;

// ─── Review list item ─────────────────────────────────────────────────────────
export const ReviewListItemSchema = z.object({
  id: z.string(),
  bookingId: z.string().nullable(),
  rating: z.number().int().min(1).max(5),
  body: z.string().nullable(),
  moderationState: z.enum(["pending", "published", "hidden"]),
  createdAt: z.string(), // ISO 8601
  /** First name + last initial only — e.g. "Amara T." */
  customerName: z.string(),
  vendorReply: z.string().nullable(),
  vendorRepliedAt: z.string().nullable(), // ISO 8601
});
export type ReviewListItem = z.infer<typeof ReviewListItemSchema>;

export const ReviewListResponseSchema = z.object({
  items: z.array(ReviewListItemSchema),
  nextCursor: z.string().nullable(),
});
export type ReviewListResponse = z.infer<typeof ReviewListResponseSchema>;

// ─── Product review list item (U27) ──────────────────────────────────────────
export const ProductReviewListItemSchema = z.object({
  id: z.string(),
  orderId: z.string().nullable(),
  rating: z.number().int().min(1).max(5),
  body: z.string().nullable(),
  moderationState: z.enum(["pending", "published", "hidden"]),
  createdAt: z.string(), // ISO 8601
  /** First name + last initial only — e.g. "Amara T." */
  customerName: z.string(),
  vendorReply: z.string().nullable(),
  vendorRepliedAt: z.string().nullable(),
});
export type ProductReviewListItem = z.infer<typeof ProductReviewListItemSchema>;

export const ProductReviewListResponseSchema = z.object({
  items: z.array(ProductReviewListItemSchema),
  nextCursor: z.string().nullable(),
});
export type ProductReviewListResponse = z.infer<typeof ProductReviewListResponseSchema>;

// ─── Admin review list item ───────────────────────────────────────────────────
export const AdminReviewListItemSchema = ReviewListItemSchema.extend({
  vendorName: z.string(),
  reportCount: z.number().int().default(0),
});
export type AdminReviewListItem = z.infer<typeof AdminReviewListItemSchema>;

// ─── Admin moderation patch ───────────────────────────────────────────────────
export const AdminModerationPatchSchema = z.object({
  state: z.enum(["published", "hidden"]),
});
export type AdminModerationPatchDto = z.infer<typeof AdminModerationPatchSchema>;
