import "server-only";
import type { DbExecutor } from "@servyn/db";
import { runAiMatchPipeline, type LlmProvider } from "@servyn/ai";
import { createLogger } from "@servyn/observability";
import type {
  AiMatchResponse,
  AiMatchResultDto,
  ServiceSearchResultDto,
} from "@servyn/shared";
import { createDiscoveryRepository } from "./repository";

const logger = createLogger({ service: "web", module: "domain.discovery.ai-match" });

export type ClassicSearchFn = (opts: {
  q: string;
  category?: string | undefined;
  geoPoint: { lat: number; lng: number } | null;
  limit: number;
}) => Promise<ServiceSearchResultDto[]>;

export interface AiMatchOpts {
  query: string;
  geoPoint: { lat: number; lng: number } | null;
  categorySlug?: string | undefined;
  hasConsent: boolean;
  provider: LlmProvider;
  db: DbExecutor;
  maxTokens?: number | undefined;
  classicSearch: ClassicSearchFn;
}

const CLASSIC_FALLBACK_LIMIT = 6;

function toClassicMatchResults(rows: ServiceSearchResultDto[]): AiMatchResultDto[] {
  return rows.map((row, index) => ({
    ...row,
    rank: index + 1,
    score: Math.max(50, 90 - index * 6),
    reason: "",
    matchSource: "classic" as const,
  }));
}

/**
 * Consent-gated AI Match orchestrator with deterministic classic-search fallback.
 *
 * - Without consent: skips LLM/embeddings completely and returns classic search results.
 * - With consent: runs the 3-step AI Match pipeline; on any failure (LLM unavailable,
 *   empty embeddings, schema error, token budget exceeded), logs a warning and falls
 *   back to classic search seamlessly.
 */
export async function aiMatch(opts: AiMatchOpts): Promise<AiMatchResponse> {
  if (!opts.hasConsent) {
    const fallbackRows = await opts.classicSearch({
      q: opts.query,
      category: opts.categorySlug,
      geoPoint: opts.geoPoint,
      limit: CLASSIC_FALLBACK_LIMIT,
    });
    return {
      results: toClassicMatchResults(fallbackRows),
      matchSource: "classic",
    };
  }

  const discoveryRepo = createDiscoveryRepository(opts.db);

  try {
    const pipelineResult = await runAiMatchPipeline({
      query: opts.query,
      geoPoint: opts.geoPoint,
      categorySlug: opts.categorySlug,
      maxTokens: opts.maxTokens,
      provider: opts.provider,
      semanticSearch: (searchOpts) => discoveryRepo.semanticSearch(searchOpts),
    });

    const results: AiMatchResultDto[] = pipelineResult.results.map((r) => ({
      ...r,
      matchSource: "ai" as const,
    }));

    return {
      results,
      matchSource: "ai",
      parsedQuery: {
        serviceType: pipelineResult.parsedQuery.serviceType,
        locationHint: pipelineResult.parsedQuery.locationHint,
        budgetMinorMax: pipelineResult.parsedQuery.budgetMinorMax,
      },
    };
  } catch (err) {
    logger.warn("aiMatch falling back to classic search", {
      error: err instanceof Error ? err.message : String(err),
    });
    const fallbackRows = await opts.classicSearch({
      q: opts.query,
      category: opts.categorySlug,
      geoPoint: opts.geoPoint,
      limit: CLASSIC_FALLBACK_LIMIT,
    });
    return {
      results: toClassicMatchResults(fallbackRows),
      matchSource: "classic",
    };
  }
}
