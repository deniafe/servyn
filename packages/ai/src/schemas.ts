import "server-only";
import { z } from "zod";

// ─── Parsed query (output of LLM parse step) ─────────────────────────────────

export const ParsedQuerySchema = z.object({
  serviceType: z.string().nullable(),
  locationHint: z.string().nullable(),
  budgetMinorMax: z.number().int().nullable(),
  timingHint: z.string().nullable(),
  constraints: z.array(z.string()),
});

export type ParsedQuery = z.infer<typeof ParsedQuerySchema>;

// ─── Re-rank output (output of LLM reason step) ──────────────────────────────

export const RankedCandidateSchema = z.object({
  entityId: z.string().min(1),
  rank: z.number().int().min(1),
  reason: z.string().max(200),
});

export type RankedCandidate = z.infer<typeof RankedCandidateSchema>;

export const AiMatchResultSchema = z.array(RankedCandidateSchema);
export type AiMatchResult = z.infer<typeof AiMatchResultSchema>;
