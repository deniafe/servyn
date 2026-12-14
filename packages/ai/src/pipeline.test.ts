import { describe, expect, it } from "vitest";
import { AppError } from "@servyn/core";
import type { ServiceSearchResultDto } from "@servyn/shared";
import type { LlmProvider } from "./provider";
import { runAiMatchPipeline } from "./pipeline";

const FIXTURE_SERVICES: ServiceSearchResultDto[] = [
  {
    serviceId: "svc_1",
    serviceTitle: "Knotless Box Braids",
    serviceDescription: "Neat knotless braids in Hulme.",
    priceMinor: 7500,
    durationMinutes: 180,
    categorySlug: "hair-beauty",
    categoryName: "Hair & Beauty",
    vendorSlug: "crown-braids",
    vendorName: "Crown Braids",
    ratingAvg: 4.9,
    ratingCount: 24,
    verificationStatus: "verified",
    area: "Hulme",
    lat: 53.46,
    lng: -2.25,
    tsRank: null,
  },
  {
    serviceId: "svc_2",
    serviceTitle: "Boho Knotless Braids",
    serviceDescription: "Lightweight boho braids.",
    priceMinor: 8500,
    durationMinutes: 210,
    categorySlug: "hair-beauty",
    categoryName: "Hair & Beauty",
    vendorSlug: "mane-studio",
    vendorName: "Mane Studio",
    ratingAvg: 4.7,
    ratingCount: 12,
    verificationStatus: "verified",
    area: "Moss Side",
    lat: 53.45,
    lng: -2.24,
    tsRank: null,
  },
];

function createFakeProvider(opts: {
  parseResponse?: unknown;
  parseTokens?: number;
  parseError?: Error;
  embedError?: Error;
  rankResponse?: unknown;
  rankTokens?: number;
  rankError?: Error;
}): LlmProvider {
  let callIndex = 0;
  return {
    generateObject<T>() {
      callIndex += 1;
      if (callIndex === 1) {
        if (opts.parseError) return Promise.reject(opts.parseError);
        return Promise.resolve({
          object: opts.parseResponse as T,
          usage: { totalTokens: opts.parseTokens ?? 80 },
        });
      }
      if (opts.rankError) return Promise.reject(opts.rankError);
      return Promise.resolve({
        object: opts.rankResponse as T,
        usage: { totalTokens: opts.rankTokens ?? 120 },
      });
    },
    generateText() {
      return Promise.resolve({ text: "ok", usage: { totalTokens: 10 } });
    },
    embed() {
      if (opts.embedError) return Promise.reject(opts.embedError);
      return Promise.resolve([Array.from({ length: 1536 }, () => 0.01)]);
    },
  };
}

describe("runAiMatchPipeline", () => {
  it("merges parsed query, semantic search, and grounded reasons", async () => {
    const provider = createFakeProvider({
      parseResponse: {
        serviceType: "knotless braids",
        locationHint: "Hulme",
        budgetMinorMax: 8000,
        timingHint: "Saturday morning",
        constraints: [],
      },
      rankResponse: [
        { entityId: "svc_1", rank: 1, reason: "Knotless braids in Hulme from £75.00" },
        { entityId: "svc_2", rank: 2, reason: "Hair & Beauty in Moss Side from £85.00" },
      ],
    });

    const result = await runAiMatchPipeline({
      query: "knotless braids under £80 in Hulme",
      geoPoint: { lat: 53.46, lng: -2.25 },
      provider,
      semanticSearch: () => Promise.resolve(FIXTURE_SERVICES),
    });

    expect(result.matchSource).toBe("ai");
    expect(result.parsedQuery.serviceType).toBe("knotless braids");
    expect(result.results).toHaveLength(2);
    expect(result.results[0]?.serviceId).toBe("svc_1");
    expect(result.results[0]?.score).toBe(100);
    expect(result.results[0]?.reason).toBe("Knotless braids in Hulme from £75.00");
    expect(result.results[1]?.rank).toBe(2);
  });

  it("throws AI_MATCH_FAILED when LLM parse step fails", async () => {
    const provider = createFakeProvider({
      parseError: new Error("provider timeout"),
    });

    await expect(
      runAiMatchPipeline({
        query: "braids in Hulme",
        geoPoint: null,
        provider,
        semanticSearch: () => Promise.resolve(FIXTURE_SERVICES),
      }),
    ).rejects.toMatchObject({ code: "AI_MATCH_FAILED" } satisfies Partial<AppError>);
  });

  it("throws AI_MATCH_FAILED when re-rank step fails", async () => {
    const provider = createFakeProvider({
      parseResponse: {
        serviceType: "braids",
        locationHint: null,
        budgetMinorMax: null,
        timingHint: null,
        constraints: [],
      },
      rankError: new Error("schema validation failed"),
    });

    await expect(
      runAiMatchPipeline({
        query: "braids",
        geoPoint: null,
        provider,
        semanticSearch: () => Promise.resolve(FIXTURE_SERVICES),
      }),
    ).rejects.toMatchObject({ code: "AI_MATCH_FAILED" } satisfies Partial<AppError>);
  });

  it("throws AI_MATCH_FAILED when token budget is exceeded", async () => {
    const provider = createFakeProvider({
      parseResponse: {
        serviceType: "braids",
        locationHint: null,
        budgetMinorMax: null,
        timingHint: null,
        constraints: [],
      },
      parseTokens: 500,
      rankResponse: [{ entityId: "svc_1", rank: 1, reason: "Matches braids" }],
      rankTokens: 400,
    });

    await expect(
      runAiMatchPipeline({
        query: "braids",
        geoPoint: null,
        maxTokens: 800,
        provider,
        semanticSearch: () => Promise.resolve(FIXTURE_SERVICES),
      }),
    ).rejects.toMatchObject({ code: "AI_MATCH_FAILED" } satisfies Partial<AppError>);
  });
});
