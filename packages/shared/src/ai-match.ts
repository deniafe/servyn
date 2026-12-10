import { z } from "zod";
import { ServiceSearchResultDtoSchema } from "./search";

// ─── Per-result DTO ───────────────────────────────────────────────────────────

export const AiMatchResultDtoSchema = ServiceSearchResultDtoSchema.extend({
  rank: z.number().int(),
  /** 0–100 for the conic-gradient ring display. */
  score: z.number().min(0).max(100),
  /** Short grounded reason (≤ 15 words). Empty string for classic-search results. */
  reason: z.string(),
  matchSource: z.enum(["ai", "classic"]),
});

export type AiMatchResultDto = z.infer<typeof AiMatchResultDtoSchema>;

// ─── Request ──────────────────────────────────────────────────────────────────

export const AiMatchRequestSchema = z.object({
  q: z.string().min(1).max(400),
  location: z.string().max(100).optional(),
  categorySlug: z.string().max(100).optional(),
  turnstileToken: z.string().min(1),
});

export type AiMatchRequest = z.infer<typeof AiMatchRequestSchema>;

// ─── Response ─────────────────────────────────────────────────────────────────

export const AiMatchResponseSchema = z.object({
  results: z.array(AiMatchResultDtoSchema),
  matchSource: z.enum(["ai", "classic"]),
  /** Only present when matchSource === "ai". */
  parsedQuery: z
    .object({
      serviceType: z.string().nullable(),
      locationHint: z.string().nullable(),
      budgetMinorMax: z.number().nullable(),
    })
    .optional(),
});

export type AiMatchResponse = z.infer<typeof AiMatchResponseSchema>;
