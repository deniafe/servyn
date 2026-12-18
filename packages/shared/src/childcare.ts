import { z } from "zod";

// ── Child details ─────────────────────────────────────────────────────────────
// PII discipline: first name + age only.
// No surname, DOB, school, address or any other identifying information.

export const ChildDetailsSchema = z.object({
  firstName: z.string().trim().min(1).max(50),
  ageYears: z.number().int().min(0).max(17),
});
export type ChildDetails = z.infer<typeof ChildDetailsSchema>;

// ── Childcare booking details ─────────────────────────────────────────────────
// Stored in bookings.childcare_details jsonb.
// Sent from the booking wizard ChildcareDetailsStep and validated on the server
// before the booking is created.

export const ChildcareDetailsSchema = z.object({
  guardianName: z.string().trim().min(1).max(100),
  emergencyContactName: z.string().trim().min(1).max(100),
  emergencyContactPhone: z.string().trim().min(7).max(20),
  children: z.array(ChildDetailsSchema).min(1).max(10),
  // parentalConsentGiven must be explicitly true — cannot be false or omitted
  parentalConsentGiven: z.literal(true),
  consentGivenAt: z.string().datetime(),
});
export type ChildcareDetails = z.infer<typeof ChildcareDetailsSchema>;

// ── Safeguarding report ───────────────────────────────────────────────────────
// POST /api/v1/safeguarding-reports

export const SafeguardingReportSchema = z.object({
  bookingId: z.string().trim().min(1).optional(),
  description: z.string().trim().min(10).max(5000),
  // R2 private bucket keys for any supporting attachments (optional)
  attachmentKeys: z.array(z.string()).max(5).optional(),
});
export type SafeguardingReportInput = z.infer<typeof SafeguardingReportSchema>;

// Admin state transition body
export const SafeguardingReportStateUpdateSchema = z.object({
  state: z.enum(["under_review", "resolved", "closed"]),
});
export type SafeguardingReportStateUpdate = z.infer<typeof SafeguardingReportStateUpdateSchema>;

// API response DTO
export const SafeguardingReportDtoSchema = z.object({
  id: z.string(),
  bookingId: z.string().nullable(),
  reporterId: z.string(),
  description: z.string(),
  state: z.enum(["open", "under_review", "resolved", "closed"]),
  createdAt: z.string(),
});
export type SafeguardingReportDto = z.infer<typeof SafeguardingReportDtoSchema>;

export const SafeguardingReportListResponseSchema = z.object({
  reports: z.array(SafeguardingReportDtoSchema),
});
export type SafeguardingReportListResponse = z.infer<typeof SafeguardingReportListResponseSchema>;
