import { z } from "zod/v4";

export const MessageAttachmentSchema = z.object({
  key: z.string(), // R2 private bucket key
  mimeType: z.string(),
  sizeBytes: z.number().int().nonnegative().optional(),
  name: z.string().optional(),
});

export const MessageAttachmentsSchema = z.array(MessageAttachmentSchema);
export type MessageAttachments = z.infer<typeof MessageAttachmentsSchema>;

// ── U32: User report schemas ──────────────────────────────────────────────────

export const UserReportReasonSchema = z.enum([
  "spam",
  "misleading",
  "offensive",
  "fake",
  "inappropriate_content",
  "harassment",
  "other",
]);
export type UserReportReason = z.infer<typeof UserReportReasonSchema>;

export const SubjectKindSchema = z.enum([
  "vendor",
  "listing",
  "review",
  "message",
  "user",
]);
export type SubjectKind = z.infer<typeof SubjectKindSchema>;

export const CreateUserReportInputSchema = z.object({
  subjectKind: SubjectKindSchema,
  subjectId: z.string().min(1),
  reason: UserReportReasonSchema,
  detail: z.string().max(1000).optional(),
});
export type CreateUserReportInput = z.infer<typeof CreateUserReportInputSchema>;

export const UserReportSchema = z.object({
  id: z.string(),
  reporterId: z.string(),
  subjectKind: SubjectKindSchema,
  subjectId: z.string(),
  reason: UserReportReasonSchema,
  detail: z.string().nullable(),
  state: z.enum(["open", "reviewed", "dismissed"]),
  createdAt: z.date(),
  updatedAt: z.date(),
});
export type UserReport = z.infer<typeof UserReportSchema>;

export const UserBlockSchema = z.object({
  id: z.string(),
  blockerId: z.string(),
  blockedId: z.string(),
  createdAt: z.date(),
});
export type UserBlock = z.infer<typeof UserBlockSchema>;
