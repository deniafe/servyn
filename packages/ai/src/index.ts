import "server-only";

export {
  createLlmProvider,
  getLlmProvider,
  DEFAULT_GEMINI_MODEL,
  DEFAULT_GEMINI_FALLBACK_MODEL,
  DEFAULT_GEMINI_EMBEDDING_MODEL,
  EMBEDDING_DIMENSIONS,
} from "./provider";
export type { LlmProvider, LlmProviderConfig } from "./provider";
export {
  withGeminiRetry,
  isTransientGeminiError,
  BACKGROUND_RETRY_OPTS,
} from "./retry";
export type { GeminiRetryOptions } from "./retry";
export { sanitizeTextForLlm } from "./sanitize";
export type { SanitizeOptions } from "./sanitize";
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
export {
  AdminBriefingAreaSchema,
  AdminBriefingActionSchema,
  AdminHealthBriefingSchema,
  ADMIN_HEALTH_BRIEFING_JSON_SCHEMA,
  ADMIN_HEALTH_BRIEFING_SYSTEM,
  adminHealthBriefingPrompt,
} from "./prompts/admin/health-briefing";
export type {
  AdminBriefingArea,
  AdminBriefingAction,
  AdminHealthBriefing,
  AdminBriefingInput,
} from "./prompts/admin/health-briefing";
export {
  AdminSupportDraftSchema,
  ADMIN_SUPPORT_DRAFT_JSON_SCHEMA,
  ADMIN_SUPPORT_DRAFT_SYSTEM,
  adminSupportDraftPrompt,
} from "./prompts/admin/support-draft";
export type {
  AdminSupportDraft,
  AdminSupportDraftInput,
} from "./prompts/admin/support-draft";
export {
  AdminDisputeSummarySchema,
  ADMIN_DISPUTE_SUMMARY_JSON_SCHEMA,
  ADMIN_DISPUTE_SUMMARY_SYSTEM,
  adminDisputeSummaryPrompt,
} from "./prompts/admin/dispute-summary";
export type {
  AdminDisputeSummary,
  AdminDisputeSummaryInput,
} from "./prompts/admin/dispute-summary";
export {
  AdminModerationTriageSchema,
  ADMIN_MODERATION_TRIAGE_JSON_SCHEMA,
  ADMIN_MODERATION_TRIAGE_SYSTEM,
  adminModerationTriagePrompt,
} from "./prompts/admin/moderation-triage";
export type {
  AdminModerationTriage,
  AdminModerationTriageInput,
} from "./prompts/admin/moderation-triage";
export {
  VendorChatReplySuggestionSchema,
  VendorChatReplySuggestionsSchema,
  VENDOR_CHAT_REPLY_JSON_SCHEMA,
  VENDOR_CHAT_REPLY_SYSTEM,
  vendorChatReplyPrompt,
} from "./prompts/vendor/chat-reply-suggestions";
export type {
  VendorChatReplySuggestion,
  VendorChatReplySuggestions,
  VendorChatReplyInput,
} from "./prompts/vendor/chat-reply-suggestions";
export {
  VendorReviewReplyDraftSchema,
  VENDOR_REVIEW_REPLY_JSON_SCHEMA,
  VENDOR_REVIEW_REPLY_SYSTEM,
  vendorReviewReplyPrompt,
} from "./prompts/vendor/review-reply-draft";
export type {
  VendorReviewReplyDraft,
  VendorReviewReplyInput,
} from "./prompts/vendor/review-reply-draft";
export {
  VendorCoachRecommendationSchema,
  VendorProfileCoachSchema,
  VENDOR_PROFILE_COACH_JSON_SCHEMA,
  VENDOR_PROFILE_COACH_SYSTEM,
  vendorProfileCoachPrompt,
} from "./prompts/vendor/profile-coach";
export type {
  VendorCoachRecommendation,
  VendorProfileCoach,
  VendorProfileCoachInput,
} from "./prompts/vendor/profile-coach";
export { AiMatchResultDtoSchema, AiMatchResponseSchema } from "@servyn/shared";
export type { AiMatchResultDto, AiMatchResponse } from "@servyn/shared";
