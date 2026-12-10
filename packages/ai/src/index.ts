import "server-only";

export { createLlmProvider, getLlmProvider } from "./provider";
export type { LlmProvider, LlmProviderConfig } from "./provider";
export { runAiMatchPipeline } from "./pipeline";
export type {
  AiMatchPipelineOpts,
  AiMatchPipelineResult,
  SemanticSearchFn,
} from "./pipeline";
export { ParsedQuerySchema, RankedCandidateSchema, AiMatchResultSchema } from "./schemas";
export type { ParsedQuery, RankedCandidate, AiMatchResult } from "./schemas";
export {
  PARSE_QUERY_SYSTEM,
  parseQueryPrompt,
  sanitizeQueryForLlm,
} from "./prompts/match/parse-query";
export {
  REASON_MATCH_SYSTEM,
  reasonMatchPrompt,
  type CandidateListing,
} from "./prompts/match/reason-match";
export { AiMatchResultDtoSchema, AiMatchResponseSchema } from "@servyn/shared";
export type { AiMatchResultDto, AiMatchResponse } from "@servyn/shared";
