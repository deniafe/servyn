import "server-only";
import { AppError } from "@servyn/core";
import { createLogger } from "@servyn/observability";
import type { ServiceSearchResultDto } from "@servyn/shared";
import type { LlmProvider } from "./provider";
import {
  ParsedQuerySchema,
  AiMatchResultSchema,
  type ParsedQuery,
  type RankedCandidate,
} from "./schemas";
import {
  PARSE_QUERY_SYSTEM,
  parseQueryPrompt,
  sanitizeQueryForLlm,
} from "./prompts/match/parse-query";
import {
  REASON_MATCH_SYSTEM,
  reasonMatchPrompt,
  type CandidateListing,
} from "./prompts/match/reason-match";

const logger = createLogger({ service: "web", module: "ai.pipeline" });

export type SemanticSearchFn = (opts: {
  queryEmbedding: number[];
  topK: number;
  geoPoint: { lat: number; lng: number } | null;
  categorySlug?: string | undefined;
}) => Promise<ServiceSearchResultDto[]>;

export interface AiMatchPipelineOpts {
  query: string;
  geoPoint: { lat: number; lng: number } | null;
  categorySlug?: string | undefined;
  topK?: number | undefined;
  maxTokens?: number | undefined;
  provider: LlmProvider;
  semanticSearch: SemanticSearchFn;
}

export interface AiMatchPipelineResult {
  results: (ServiceSearchResultDto & { rank: number; score: number; reason: string })[];
  parsedQuery: ParsedQuery;
  matchSource: "ai";
}

const RETRIEVAL_TOP_K = 10;
const OUTPUT_TOP_K = 6;

const PARSED_QUERY_JSON_SCHEMA: Record<string, unknown> = {
  type: "object",
  properties: {
    serviceType: { type: ["string", "null"] },
    locationHint: { type: ["string", "null"] },
    budgetMinorMax: { type: ["integer", "null"] },
    timingHint: { type: ["string", "null"] },
    constraints: { type: "array", items: { type: "string" } },
  },
  required: ["serviceType", "locationHint", "budgetMinorMax", "timingHint", "constraints"],
};

const AI_MATCH_RESULT_JSON_SCHEMA: Record<string, unknown> = {
  type: "array",
  items: {
    type: "object",
    properties: {
      entityId: { type: "string" },
      rank: { type: "integer" },
      reason: { type: "string" },
    },
    required: ["entityId", "rank", "reason"],
  },
};

/**
 * Three-step AI Match pipeline:
 * 1. Parse: LLM converts free text → ParsedQuery (structured intent)
 * 2. Retrieve: pgvector cosine similarity → top-K ServiceSearchResultDto
 * 3. Re-rank + reason: LLM re-ranks and writes one grounded reason per result
 *
 * Any step failure throws AppError { code: "AI_MATCH_FAILED" }.
 */
export async function runAiMatchPipeline(
  opts: AiMatchPipelineOpts,
): Promise<AiMatchPipelineResult> {
  const topK = opts.topK ?? RETRIEVAL_TOP_K;
  const maxTokens = opts.maxTokens ?? 800;
  const sanitizedQuery = sanitizeQueryForLlm(opts.query);

  // ── Step 1: Parse query ────────────────────────────────────────────────────
  let parsedQuery: ParsedQuery;
  let parseTokensUsed = 0;
  try {
    const parseResult = await opts.provider.generateObject({
      system: PARSE_QUERY_SYSTEM,
      prompt: parseQueryPrompt(sanitizedQuery),
      schema: ParsedQuerySchema,
      jsonSchema: PARSED_QUERY_JSON_SCHEMA,
      maxTokens: Math.min(200, maxTokens),
    });
    parsedQuery = parseResult.object;
    parseTokensUsed = parseResult.usage.totalTokens;
    logger.info("ai.pipeline: query parsed", {
      serviceType: parsedQuery.serviceType,
      locationHint: parsedQuery.locationHint,
    });
  } catch (err) {
    logger.warn("ai.pipeline: parse step failed", {
      error: err instanceof Error ? err.message : String(err),
    });
    throw new AppError("AI_MATCH_FAILED", "Failed to parse search query.", 500);
  }

  if (parseTokensUsed >= maxTokens) {
    logger.warn("ai.pipeline: token budget reached after parse step", {
      parseTokensUsed,
      maxTokens,
    });
    throw new AppError("AI_MATCH_FAILED", "Token budget exceeded.", 500);
  }

  // ── Step 2: Retrieve via pgvector ──────────────────────────────────────────
  let queryEmbedding: number[];
  try {
    const embeddings = await opts.provider.embed([sanitizedQuery]);
    if (!embeddings[0] || embeddings[0].length === 0) {
      throw new Error("empty embedding returned");
    }
    queryEmbedding = embeddings[0];
  } catch (err) {
    logger.warn("ai.pipeline: embed step failed", {
      error: err instanceof Error ? err.message : String(err),
    });
    throw new AppError("AI_MATCH_FAILED", "Failed to generate query embedding.", 500);
  }

  let retrieved: ServiceSearchResultDto[];
  try {
    retrieved = await opts.semanticSearch({
      queryEmbedding,
      topK,
      geoPoint: opts.geoPoint,
      categorySlug: opts.categorySlug,
    });
  } catch (err) {
    logger.warn("ai.pipeline: semantic search failed", {
      error: err instanceof Error ? err.message : String(err),
    });
    throw new AppError("AI_MATCH_FAILED", "Semantic search failed.", 500);
  }

  if (retrieved.length === 0) {
    throw new AppError(
      "AI_MATCH_FAILED",
      "No semantic search results — embeddings may not exist yet.",
      500,
    );
  }

  // ── Step 3: Re-rank + reason ───────────────────────────────────────────────
  const candidates: CandidateListing[] = retrieved.map((r) => ({
    entityId: r.serviceId,
    title: r.serviceTitle,
    categoryName: r.categoryName,
    areaName: r.area,
    priceMinor: r.priceMinor,
    ratingAvg: r.ratingAvg,
  }));

  let ranked: RankedCandidate[];
  try {
    const remainingTokens = maxTokens - parseTokensUsed;
    const reasonResult = await opts.provider.generateObject({
      system: REASON_MATCH_SYSTEM,
      prompt: reasonMatchPrompt(sanitizedQuery, candidates),
      schema: AiMatchResultSchema,
      jsonSchema: AI_MATCH_RESULT_JSON_SCHEMA,
      maxTokens: remainingTokens,
    });

    if (parseTokensUsed + reasonResult.usage.totalTokens > maxTokens) {
      throw new AppError("AI_MATCH_FAILED", "Token budget exceeded.", 500);
    }

    ranked = reasonResult.object;
  } catch (err) {
    if (err instanceof AppError) throw err;
    logger.warn("ai.pipeline: re-rank step failed", {
      error: err instanceof Error ? err.message : String(err),
    });
    throw new AppError("AI_MATCH_FAILED", "Failed to re-rank candidates.", 500);
  }

  // ── Merge ranks and reasons onto retrieved results ─────────────────────────
  const rankedById = new Map<string, RankedCandidate>(
    ranked.map((r) => [r.entityId, r]),
  );

  const merged = retrieved
    .map((r) => {
      const rankedEntry = rankedById.get(r.serviceId);
      return {
        ...r,
        rank: rankedEntry?.rank ?? 999,
        score: rankedEntry
          ? Math.round(100 - ((rankedEntry.rank - 1) / Math.max(ranked.length - 1, 1)) * 40)
          : 50,
        reason: rankedEntry?.reason ?? "",
      };
    })
    .filter((r) => r.reason.length > 0)
    .sort((a, b) => a.rank - b.rank)
    .slice(0, OUTPUT_TOP_K);

  if (merged.length === 0) {
    throw new AppError("AI_MATCH_FAILED", "No valid ranked reasons returned.", 500);
  }

  logger.info("ai.pipeline: pipeline complete", {
    retrieved: retrieved.length,
    output: merged.length,
  });

  return { results: merged, parsedQuery, matchSource: "ai" };
}
