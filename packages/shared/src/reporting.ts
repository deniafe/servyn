import { z } from "zod";

// ─── U32: Reporting & Blocking shared DTOs ────────────────────────────────────

export const UserReportReasonDtoSchema = z.enum([
  "spam",
  "misleading",
  "offensive",
  "fake",
  "inappropriate_content",
  "harassment",
  "other",
]);
export type UserReportReasonDto = z.infer<typeof UserReportReasonDtoSchema>;

export const SubjectKindDtoSchema = z.enum([
  "vendor",
  "listing",
  "review",
  "message",
  "user",
]);
export type SubjectKindDto = z.infer<typeof SubjectKindDtoSchema>;

export const CreateUserReportInputSchema = z.object({
  subjectKind: SubjectKindDtoSchema,
  subjectId: z.string().min(1),
  reason: UserReportReasonDtoSchema,
  detail: z.string().max(1000).optional(),
});
export type CreateUserReportInput = z.infer<typeof CreateUserReportInputSchema>;

export const UserReportDtoSchema = z.object({
  id: z.string(),
  reporterId: z.string(),
  reporterEmail: z.string().optional(),
  subjectKind: SubjectKindDtoSchema,
  subjectId: z.string(),
  reason: UserReportReasonDtoSchema,
  detail: z.string().nullable(),
  state: z.enum(["open", "reviewed", "dismissed"]),
  createdAt: z.string(),
});
export type UserReportDto = z.infer<typeof UserReportDtoSchema>;

export const UpdateUserReportInputSchema = z.object({
  state: z.enum(["reviewed", "dismissed"]),
  adminNote: z.string().max(500).optional(),
});
export type UpdateUserReportInput = z.infer<typeof UpdateUserReportInputSchema>;

export const UserBlockDtoSchema = z.object({
  id: z.string(),
  blockedId: z.string(),
  blockedDisplayName: z.string(),
  blockedEmail: z.string(),
  blockedRoles: z.array(z.enum(["customer", "vendor", "seller"])).default(["customer"]),
  createdAt: z.string(),
});
export type UserBlockDto = z.infer<typeof UserBlockDtoSchema>;
