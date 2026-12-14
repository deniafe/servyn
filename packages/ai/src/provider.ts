import "server-only";
import { GoogleGenAI } from "@google/genai";
import { embedMany, generateObject, generateText } from "ai";
import { createOpenAI } from "@ai-sdk/openai";
import { createAnthropic } from "@ai-sdk/anthropic";
import type { ZodType } from "zod";
import { createLogger } from "@servyn/observability";
import { AppError } from "@servyn/core";
import { withGeminiRetry } from "./retry";

const logger = createLogger({ service: "web", module: "ai.provider" });

export const DEFAULT_GEMINI_MODEL = "gemini-3.5-flash-lite";
export const DEFAULT_GEMINI_FALLBACK_MODEL = "gemini-3.1-flash-lite";
export const DEFAULT_GEMINI_EMBEDDING_MODEL = "gemini-embedding-001";
export const EMBEDDING_DIMENSIONS = 1536;

export interface LlmProvider {
  generateObject<T>(opts: {
    prompt: string;
    system: string;
    schema: ZodType<T>;
    jsonSchema?: Record<string, unknown>;
    maxTokens?: number;
  }): Promise<{ object: T; usage: { totalTokens: number } }>;
  generateText(opts: {
    prompt: string;
    system: string;
    maxTokens?: number;
  }): Promise<{ text: string; usage: { totalTokens: number } }>;
  embed(texts: string[]): Promise<number[][]>;
}

export interface LlmProviderConfig {
  provider: "gemini" | "openai" | "anthropic";
  model: string;
  fallbackModel?: string | undefined;
  embeddingModel: string;
  geminiApiKey?: string | undefined;
  openaiApiKey?: string | undefined;
  anthropicApiKey?: string | undefined;
}

const GEMINI_ATTEMPT_TIMEOUT_MS = 4500;

async function withAttemptTimeout<T>(promise: Promise<T>, timeoutMs = GEMINI_ATTEMPT_TIMEOUT_MS): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_resolve, reject) => {
        timer = setTimeout(() => {
          reject(Object.assign(new Error(`Gemini request timed out after ${timeoutMs}ms`), { status: 504 }));
        }, timeoutMs);
      }),
    ]);
  } finally {
    if (timer !== undefined) {
      clearTimeout(timer);
    }
  }
}

function stripJsonCodeFences(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.startsWith("```")) {
    return trimmed
      .replace(/^```(?:json)?\s*/i, "")
      .replace(/\s*```$/, "")
      .trim();
  }
  return trimmed;
}

// ── Null provider — used when API keys are absent ────────────────────────────

class NullLlmProvider implements LlmProvider {
  generateObject<T>(): Promise<{ object: T; usage: { totalTokens: number } }> {
    return Promise.reject(
      new AppError(
        "LLM_UNAVAILABLE",
        "AI is not configured — no API key available.",
        503,
      ),
    );
  }

  generateText(): Promise<{ text: string; usage: { totalTokens: number } }> {
    return Promise.reject(
      new AppError(
        "LLM_UNAVAILABLE",
        "AI is not configured — no API key available.",
        503,
      ),
    );
  }

  embed(): Promise<number[][]> {
    return Promise.reject(
      new AppError(
        "LLM_UNAVAILABLE",
        "AI is not configured — no API key available.",
        503,
      ),
    );
  }
}

// ── Gemini provider (@google/genai Interactions API + free-tier retry) ───────

class GeminiLlmProvider implements LlmProvider {
  private readonly client: GoogleGenAI;
  private readonly model: string;
  private readonly fallbackModel: string;
  private readonly embeddingModel: string;

  constructor(config: LlmProviderConfig) {
    this.client = new GoogleGenAI({ apiKey: config.geminiApiKey ?? "" });
    this.model = config.model || DEFAULT_GEMINI_MODEL;
    this.fallbackModel = config.fallbackModel || DEFAULT_GEMINI_FALLBACK_MODEL;
    this.embeddingModel = config.embeddingModel || DEFAULT_GEMINI_EMBEDDING_MODEL;
  }

  async generateObject<T>(opts: {
    prompt: string;
    system: string;
    schema: ZodType<T>;
    jsonSchema?: Record<string, unknown>;
    maxTokens?: number;
  }): Promise<{ object: T; usage: { totalTokens: number } }> {
    try {
      const interaction = await withGeminiRetry(async (_attempt, useFallbackModel) => {
        const activeModel = useFallbackModel ? this.fallbackModel : this.model;
        return withAttemptTimeout(
          this.client.interactions.create({
            model: activeModel,
            input: opts.prompt,
            system_instruction: `${opts.system}\n\nRespond with valid JSON only.`,
            store: false,
            generation_config: {
              max_output_tokens: opts.maxTokens ?? 1000,
            },
            ...(opts.jsonSchema
              ? {
                  response_format: {
                    type: "text" as const,
                    mime_type: "application/json",
                    schema: opts.jsonSchema,
                  },
                }
              : {}),
          }),
        );
      });

      const rawText = interaction.output_text;
      if (!rawText) {
        throw new Error("Gemini returned an empty response.");
      }

      const parsedJson: unknown = JSON.parse(stripJsonCodeFences(rawText));
      const object = opts.schema.parse(parsedJson);
      const totalTokens = interaction.usage?.total_tokens ?? 0;

      return { object, usage: { totalTokens } };
    } catch (err) {
      logger.error("Gemini generateObject failed", {
        model: this.model,
        fallbackModel: this.fallbackModel,
        error: err instanceof Error ? err.message : String(err),
      });
      throw new AppError("LLM_UNAVAILABLE", "Gemini AI request failed.", 503);
    }
  }

  async generateText(opts: {
    prompt: string;
    system: string;
    maxTokens?: number;
  }): Promise<{ text: string; usage: { totalTokens: number } }> {
    try {
      const interaction = await withGeminiRetry(async (_attempt, useFallbackModel) => {
        const activeModel = useFallbackModel ? this.fallbackModel : this.model;
        return withAttemptTimeout(
          this.client.interactions.create({
            model: activeModel,
            input: opts.prompt,
            system_instruction: opts.system,
            store: false,
            generation_config: {
              max_output_tokens: opts.maxTokens ?? 800,
            },
          }),
        );
      });

      const text = interaction.output_text?.trim();
      if (!text) {
        throw new Error("Gemini returned an empty text response.");
      }

      const totalTokens = interaction.usage?.total_tokens ?? 0;
      return { text, usage: { totalTokens } };
    } catch (err) {
      logger.error("Gemini generateText failed", {
        model: this.model,
        fallbackModel: this.fallbackModel,
        error: err instanceof Error ? err.message : String(err),
      });
      throw new AppError("LLM_UNAVAILABLE", "Gemini AI text request failed.", 503);
    }
  }

  async embed(texts: string[]): Promise<number[][]> {
    if (texts.length === 0) return [];
    try {
      const response = await withGeminiRetry(async () =>
        this.client.models.embedContent({
          model: this.embeddingModel,
          contents: texts,
          config: {
            outputDimensionality: EMBEDDING_DIMENSIONS,
          },
        }),
      );

      const embeddings = (response.embeddings ?? []).map((e) => e.values ?? []);
      if (embeddings.length === 0 || embeddings.some((vec) => vec.length === 0)) {
        throw new Error("Gemini returned empty embeddings.");
      }
      return embeddings;
    } catch (err) {
      logger.error("Gemini embed failed", {
        model: this.embeddingModel,
        error: err instanceof Error ? err.message : String(err),
      });
      throw new AppError("LLM_UNAVAILABLE", "Gemini embedding request failed.", 503);
    }
  }
}

// ── Legacy OpenAI / Anthropic provider ───────────────────────────────────────

class RealLlmProvider implements LlmProvider {
  private readonly config: LlmProviderConfig;

  constructor(config: LlmProviderConfig) {
    this.config = config;
  }

  async generateObject<T>(opts: {
    prompt: string;
    system: string;
    schema: ZodType<T>;
    jsonSchema?: Record<string, unknown>;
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

  async generateText(opts: {
    prompt: string;
    system: string;
    maxTokens?: number;
  }): Promise<{ text: string; usage: { totalTokens: number } }> {
    const { provider, model, openaiApiKey, anthropicApiKey } = this.config;

    const languageModel =
      provider === "openai"
        ? createOpenAI({ apiKey: openaiApiKey ?? "" })(model)
        : createAnthropic({ apiKey: anthropicApiKey ?? "" })(model);

    try {
      const result = await generateText({
        model: languageModel,
        system: opts.system,
        prompt: opts.prompt,
        maxTokens: opts.maxTokens ?? 800,
      });

      return {
        text: result.text,
        usage: { totalTokens: result.usage.totalTokens },
      };
    } catch (err) {
      logger.error("LLM generateText failed", {
        provider,
        model,
        error: err instanceof Error ? err.message : String(err),
      });
      throw new AppError("LLM_UNAVAILABLE", "AI provider text request failed.", 503);
    }
  }

  async embed(texts: string[]): Promise<number[][]> {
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
  const hasGemini = !!config.geminiApiKey;
  const hasOpenAI = !!config.openaiApiKey;
  const hasAnthropic = !!config.anthropicApiKey;

  if (config.provider === "gemini") {
    if (!hasGemini) {
      logger.warn("AI_PROVIDER=gemini but GEMINI_API_KEY missing — using NullProvider", {});
      return new NullLlmProvider();
    }
    return new GeminiLlmProvider(config);
  }

  if (!hasOpenAI && !hasAnthropic) {
    logger.warn("No AI API keys configured — AI features will degrade gracefully", {});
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

  const rawProvider = process.env["AI_PROVIDER"]?.trim().toLowerCase();
  const hasGeminiKey = !!process.env["GEMINI_API_KEY"]?.trim();
  const hasOpenAIKey = !!process.env["OPENAI_API_KEY"]?.trim();
  const hasAnthropicKey = !!process.env["ANTHROPIC_API_KEY"]?.trim();

  const provider: LlmProviderConfig["provider"] =
    rawProvider === "anthropic"
      ? "anthropic"
      : rawProvider === "openai"
        ? "openai"
        : rawProvider === "gemini" || hasGeminiKey
          ? "gemini"
          : hasOpenAIKey
            ? "openai"
            : hasAnthropicKey
              ? "anthropic"
              : "gemini";

  _provider = createLlmProvider({
    provider,
    model:
      process.env["AI_MODEL"]?.trim() ||
      (provider === "gemini" ? DEFAULT_GEMINI_MODEL : "gpt-4o-mini"),
    fallbackModel: process.env["AI_FALLBACK_MODEL"]?.trim() || DEFAULT_GEMINI_FALLBACK_MODEL,
    embeddingModel:
      process.env["AI_EMBEDDING_MODEL"]?.trim() ||
      (provider === "gemini" ? DEFAULT_GEMINI_EMBEDDING_MODEL : "text-embedding-3-small"),
    geminiApiKey: process.env["GEMINI_API_KEY"]?.trim(),
    openaiApiKey: process.env["OPENAI_API_KEY"]?.trim(),
    anthropicApiKey: process.env["ANTHROPIC_API_KEY"]?.trim(),
  });

  return _provider;
}
