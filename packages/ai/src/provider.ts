import "server-only";
import { embedMany, generateObject } from "ai";
import { createOpenAI } from "@ai-sdk/openai";
import { createAnthropic } from "@ai-sdk/anthropic";
import type { ZodType } from "zod";
import { createLogger } from "@servyn/observability";
import { AppError } from "@servyn/core";

const logger = createLogger({ service: "web", module: "ai.provider" });

export interface LlmProvider {
  generateObject<T>(opts: {
    prompt: string;
    system: string;
    schema: ZodType<T>;
    maxTokens?: number;
  }): Promise<{ object: T; usage: { totalTokens: number } }>;
  embed(texts: string[]): Promise<number[][]>;
}

export interface LlmProviderConfig {
  provider: "openai" | "anthropic";
  model: string;
  embeddingModel: string;
  openaiApiKey?: string | undefined;
  anthropicApiKey?: string | undefined;
}

// ── Null provider — used when API keys are absent ────────────────────────────

class NullLlmProvider implements LlmProvider {
  generateObject<T>(): Promise<{ object: T; usage: { totalTokens: number } }> {
    return Promise.reject(
      new AppError(
        "LLM_UNAVAILABLE",
        "AI Match is not configured — no API key available.",
        503,
      ),
    );
  }

  embed(): Promise<number[][]> {
    return Promise.reject(
      new AppError(
        "LLM_UNAVAILABLE",
        "AI Match is not configured — no API key available.",
        503,
      ),
    );
  }
}

// ── Real provider ─────────────────────────────────────────────────────────────

class RealLlmProvider implements LlmProvider {
  private readonly config: LlmProviderConfig;

  constructor(config: LlmProviderConfig) {
    this.config = config;
  }

  async generateObject<T>(opts: {
    prompt: string;
    system: string;
    schema: ZodType<T>;
    maxTokens?: number;
  }): Promise<{ object: T; usage: { totalTokens: number } }> {
    const { provider, model, openaiApiKey, anthropicApiKey } = this.config;

    const languageModel =
      provider === "openai"
        ? createOpenAI({ apiKey: openaiApiKey ?? "" })(model)
        : createAnthropic({ apiKey: anthropicApiKey ?? "" })(model);

    try {
      const result = await generateObject({
        model: languageModel,
        schema: opts.schema,
        system: opts.system,
        prompt: opts.prompt,
        maxTokens: opts.maxTokens ?? 800,
      });

      return {
        object: result.object,
        usage: { totalTokens: result.usage.totalTokens },
      };
    } catch (err) {
      logger.error("LLM generateObject failed", {
        provider,
        model,
        error: err instanceof Error ? err.message : String(err),
      });
      throw new AppError("LLM_UNAVAILABLE", "AI provider request failed.", 503);
    }
  }

  async embed(texts: string[]): Promise<number[][]> {
    // Embeddings always go through OpenAI (text-embedding-3-small)
    // even when the LLM provider is Anthropic.
    const openaiKey = this.config.openaiApiKey;
    if (!openaiKey) {
      throw new AppError(
        "LLM_UNAVAILABLE",
        "OpenAI API key required for embeddings.",
        503,
      );
    }

    const openai = createOpenAI({ apiKey: openaiKey });
    try {
      const result = await embedMany({
        model: openai.embedding(this.config.embeddingModel),
        values: texts,
      });
      return result.embeddings;
    } catch (err) {
      logger.error("LLM embed failed", {
        model: this.config.embeddingModel,
        error: err instanceof Error ? err.message : String(err),
      });
      throw new AppError("LLM_UNAVAILABLE", "Embedding request failed.", 503);
    }
  }
}

// ── Factory ───────────────────────────────────────────────────────────────────

export function createLlmProvider(config: LlmProviderConfig): LlmProvider {
  const hasOpenAI = !!config.openaiApiKey;
  const hasAnthropic = !!config.anthropicApiKey;

  if (!hasOpenAI && !hasAnthropic) {
    logger.warn("No AI API keys configured — AI Match will fall back to classic search", {});
    return new NullLlmProvider();
  }

  if (config.provider === "openai" && !hasOpenAI) {
    logger.warn("AI_PROVIDER=openai but OPENAI_API_KEY missing — using NullProvider", {});
    return new NullLlmProvider();
  }

  if (config.provider === "anthropic" && !hasAnthropic) {
    logger.warn("AI_PROVIDER=anthropic but ANTHROPIC_API_KEY missing — using NullProvider", {});
    return new NullLlmProvider();
  }

  return new RealLlmProvider(config);
}

// ── Singleton provider from env ───────────────────────────────────────────────

let _provider: LlmProvider | null = null;

export function getLlmProvider(): LlmProvider {
  if (_provider) return _provider;

  const provider = process.env["AI_PROVIDER"] === "anthropic" ? "anthropic" : "openai";

  _provider = createLlmProvider({
    provider,
    model: process.env["AI_MODEL"] ?? "gpt-4o-mini",
    embeddingModel: process.env["AI_EMBEDDING_MODEL"] ?? "text-embedding-3-small",
    openaiApiKey: process.env["OPENAI_API_KEY"],
    anthropicApiKey: process.env["ANTHROPIC_API_KEY"],
  });

  return _provider;
}
