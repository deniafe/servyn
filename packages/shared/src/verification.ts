import { z } from "zod";

export const VERIFICATION_KINDS = [
  "identity",
  "business",
  "dbs",
  "qualification",
  "reference",
  "insurance",
] as const;
export const VerificationKindDtoSchema = z.enum(VERIFICATION_KINDS);
export type VerificationKindDto = z.infer<typeof VerificationKindDtoSchema>;

export const VERIFICATION_STATES = [
  "unverified",
  "pending",
  "verified",
  "rejected",
  "expired",
] as const;
export const VerificationStateDtoSchema = z.enum(VERIFICATION_STATES);
export type VerificationStateDto = z.infer<typeof VerificationStateDtoSchema>;

export const VerificationMetadataDtoSchema = z
  .object({
    issuedBy: z.string().max(200).optional(),
    certificateNumber: z.string().max(100).optional(),
    notes: z.string().max(500).optional(),
  })
  .optional();
export type VerificationMetadataDto = z.infer<typeof VerificationMetadataDtoSchema>;

export const VerificationDtoSchema = z.object({
  id: z.string(),
  vendorId: z.string(),
  kind: VerificationKindDtoSchema,
  state: VerificationStateDtoSchema,
  objectKey: z.string().nullable(),
  expiresOn: z.string().nullable(), // ISO 8601 date string
  metadata: VerificationMetadataDtoSchema,
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type VerificationDto = z.infer<typeof VerificationDtoSchema>;

// API request bodies
export const CreateVerificationSchema = z.object({
  kind: VerificationKindDtoSchema,
  expiresOn: z.string().nullable().optional(), // ISO 8601 date
  metadata: VerificationMetadataDtoSchema,
  contentType: z
    .string()
    .regex(/^(image\/(jpeg|png|webp)|application\/pdf)$/, "Must be JPEG, PNG, WebP, or PDF")
    .optional()
    .default("application/pdf"),
});
export type CreateVerificationInput = z.infer<typeof CreateVerificationSchema>;

export const UpdateVerificationMetadataSchema = z.object({
  expiresOn: z.string().nullable().optional(),
  metadata: VerificationMetadataDtoSchema,
});
export type UpdateVerificationMetadataInput = z.infer<typeof UpdateVerificationMetadataSchema>;

// API response shapes
export const VerificationListResponseSchema = z.object({
  verifications: z.array(VerificationDtoSchema),
  rolledUpStatus: z.enum(["unverified", "pending", "verified", "rejected"]),
  requiredKinds: z.array(VerificationKindDtoSchema),
  missingKinds: z.array(VerificationKindDtoSchema),
  canPublish: z.boolean(),
});
export type VerificationListResponse = z.infer<typeof VerificationListResponseSchema>;

export const CreateVerificationResponseSchema = z.object({
  verification: VerificationDtoSchema,
  uploadUrl: z.string().url(),
  objectKey: z.string(),
});
export type CreateVerificationResponse = z.infer<typeof CreateVerificationResponseSchema>;
