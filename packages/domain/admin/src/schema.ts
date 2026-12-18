import { z } from "zod/v4";
import type { AdminRole } from "@servyn/shared";

export const SupportTicketStateSchema = z.enum(["open", "in_progress", "resolved", "closed"]);
export type SupportTicketState = z.infer<typeof SupportTicketStateSchema>;

export const SupportQueueSchema = z.enum([
  "general",
  "payments",
  "disputes",
  "safety",
  "technical",
  "listing_reports",
]);
export type SupportQueue = z.infer<typeof SupportQueueSchema>;

export const ExportJobKindSchema = z.enum([
  "transactions",
  "bookings",
  "tax_summary",
  "gdpr_export",
  "audit_log",
]);
export type ExportJobKind = z.infer<typeof ExportJobKindSchema>;

export const ExportFormatSchema = z.enum(["csv", "pdf"]);
export type ExportFormat = z.infer<typeof ExportFormatSchema>;

export const ExportJobStateSchema = z.enum(["pending", "processing", "completed", "failed"]);
export type ExportJobState = z.infer<typeof ExportJobStateSchema>;

export const AuditLogMetadataSchema = z.record(z.string(), z.unknown());
export type AuditLogMetadata = z.infer<typeof AuditLogMetadataSchema>;

export const FeeModelSchema = z.enum(["on_top", "taken_out"]);
export type FeeModel = z.infer<typeof FeeModelSchema>;

export const FeeConfigSchema = z.object({
  model: FeeModelSchema,
  pctBps: z.number().int().min(0).max(10000),
  sellerOnboardingMode: z
    .enum(["open", "invite_only", "approval_only"])
    .default("open"),
});
export type FeeConfigData = z.infer<typeof FeeConfigSchema>;

export const SlaQueueSchema = z.enum([
  "disputes",
  "verifications",
  "support_general",
  "support_payments",
  "support_safety",
  "support_technical",
  "listings",
  "safeguarding",
]);
export type SlaQueue = z.infer<typeof SlaQueueSchema>;

export const SlaConfigEntrySchema = z.object({
  queue: SlaQueueSchema,
  targetHours: z.number().int().min(1).max(720),
  assigneeEmail: z.preprocess(
    (val) => (typeof val === "string" && val.trim() === "" ? undefined : typeof val === "string" ? val.trim() : val),
    z.string().email().optional(),
  ),
});
export type SlaConfigEntry = z.infer<typeof SlaConfigEntrySchema>;

export const SlaConfigSchema = z.array(SlaConfigEntrySchema);
export type SlaConfig = z.infer<typeof SlaConfigSchema>;

export const TicketNoteSchema = z.object({
  id: z.string(),
  adminId: z.string(),
  text: z.string(),
  createdAt: z.string(), // ISO string
  reportId: z.string().optional(),
  subjectKind: z.string().optional(),
  subjectId: z.string().optional(),
});
export type TicketNote = z.infer<typeof TicketNoteSchema>;

export const TicketNotesArraySchema = z.array(TicketNoteSchema);

// Admin vendor rows
export interface AdminVendorRow {
  id: string;
  userId: string;
  businessName: string;
  slug: string;
  ownerEmail: string;
  verificationStatus: string;
  listingCount: number;
  bookingCount: number;
  joinedAt: Date;
  isSuspended: boolean;
  isSeller: boolean;
  stripeAccountId: string | null;
}

// Admin booking rows
export interface AdminBookingRow {
  id: string;
  serviceTitle: string;
  vendorName: string;
  customerEmail: string;
  status: string;
  paymentState: string | null;
  bookedAt: Date;
  amountMinor: number;
}

// Admin payment rows
export interface AdminPaymentRow {
  id: string;
  bookingId: string | null;
  orderId: string | null;
  amountMinor: number;
  state: string;
  vendorName: string;
  autoReleaseAt: Date | null;
  createdAt: Date;
  stripePaymentIntentId: string | null;
}

// Admin order rows
export interface AdminOrderRow {
  id: string;
  sellerName: string;
  customerEmail: string;
  itemCount: number;
  totalMinor: number;
  status: string;
  paymentState: string | null;
  placedAt: Date;
}

// Admin user rows
export interface AdminUserRow {
  id: string;
  email: string;
  status: string;
  roles: string[];
  isAdmin: boolean;
  adminRoles: AdminRole[];
  promotedBy?: string | null;
  joinedAt: Date;
}

export interface AdminInvitationItem {
  id: string;
  token: string;
  email: string;
  adminRoles: AdminRole[];
  invitedByEmail: string | null;
  status: "pending" | "accepted" | "revoked";
  acceptedAt: Date | null;
  expiresAt: Date;
  createdAt: Date;
}

export interface AdminUserDetail extends AdminUserRow {
  vendorId: string | null;
  businessName: string | null;
  clerkUserId: string;
}

export interface AdminVendorServiceRow {
  id: string;
  title: string;
  slug: string;
  categoryName: string | null;
  priceMinor: number;
  bookingModel: string;
  listingStatus: string;
  createdAt: Date;
}

export interface AdminVendorDetail {
  id: string;
  userId: string;
  businessName: string;
  slug: string;
  description: string | null;
  ownerEmail: string;
  verificationStatus: string;
  stripeAccountId: string | null;
  isSeller: boolean;
  isSuspended: boolean;
  bookingCount: number;
  earningsMinor: number;
  joinedAt: Date;
  services: AdminVendorServiceRow[];
}

// U34: Recruitment pipeline types
export const InvitationStatusSchema = z.enum(["pending", "claimed", "onboarded"]);
export type InvitationStatus = z.infer<typeof InvitationStatusSchema>;

export interface RecruitmentVendorStats {
  total: number;
  verified: number;
  active: number;
}

export interface RecruitmentCategoryMixRow {
  id: string;
  name: string;
  slug: string;
  total: number;
  active: number;
}

export interface RecruitmentInvitationRow {
  id: string;
  note: string | null;
  status: InvitationStatus;
  token: string;
  expiresAt: Date;
  claimedVendorId: string | null;
  claimedVendorName: string | null;
}

// U36: Admin dashboard chart data
export interface AdminDailyTrendPoint {
  date: string; // YYYY-MM-DD
  bookings: number;
  orders: number;
  gmvMinor: number;
}

export interface AdminQueueBacklogPoint {
  queue: string;
  open: number;
  slaBreached: number;
  href: string;
}

export interface AdminPaymentFlowPoint {
  label: string;
  heldMinor: number;
  releasedMinor: number;
  refundedMinor: number;
}

export interface AdminOnboardingFunnelPoint {
  stage: string;
  count: number;
}

export interface AdminDashboardChartsData {
  dailyTrend: AdminDailyTrendPoint[];
  queueBacklog: AdminQueueBacklogPoint[];
  paymentFlow: AdminPaymentFlowPoint[];
  onboardingFunnel: AdminOnboardingFunnelPoint[];
}

export interface FlaggedListingRow {
  id: string;
  kind: "service" | "product";
  title: string;
  vendorName: string;
  listingStatus: string;
  createdAt: Date;
}
