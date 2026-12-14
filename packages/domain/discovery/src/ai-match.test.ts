import { describe, expect, it, vi } from "vitest";
import type { LlmProvider } from "@servyn/ai";
import type { DbExecutor } from "@servyn/db";
import type { ServiceSearchResultDto } from "@servyn/shared";
import { aiMatch } from "./ai-match";

const CLASSIC_ROW: ServiceSearchResultDto = {
  serviceId: "svc_classic_1",
  serviceTitle: "Classic Box Braids",
  serviceDescription: "Protective styling in Hulme.",
  priceMinor: 7000,
  durationMinutes: 180,
  categorySlug: "hair-beauty",
  categoryName: "Hair & Beauty",
  vendorSlug: "crown-braids",
  vendorName: "Crown Braids",
  ratingAvg: 4.8,
  ratingCount: 18,
  verificationStatus: "verified",
  area: "Hulme",
  lat: 53.46,
  lng: -2.25,
  tsRank: 0.5,
};

const FAKE_DB = {} as unknown as DbExecutor;

describe("aiMatch", () => {
  it("skips provider and returns classic results when hasConsent is false", async () => {
    const generateObject = vi.fn();
    const embed = vi.fn();
    const provider: LlmProvider = { generateObject, generateText: vi.fn(), embed };
    const classicSearch = vi.fn(() => Promise.resolve([CLASSIC_ROW]));

    const res = await aiMatch({
      query: "braids in Hulme",
      geoPoint: null,
      hasConsent: false,
      provider,
      db: FAKE_DB,
      classicSearch,
    });

    expect(res.matchSource).toBe("classic");
    expect(res.parsedQuery).toBeUndefined();
    expect(res.results).toHaveLength(1);
    expect(res.results[0]?.matchSource).toBe("classic");
    expect(generateObject).not.toHaveBeenCalled();
    expect(embed).not.toHaveBeenCalled();
    expect(classicSearch).toHaveBeenCalledOnce();
  });

  it("falls back to classic search when AI pipeline fails", async () => {
    const provider: LlmProvider = {
      generateObject: vi.fn(() => Promise.reject(new Error("LLM unavailable"))),
      generateText: vi.fn(),
      embed: vi.fn(() => Promise.resolve([])),
    };
    const classicSearch = vi.fn(() => Promise.resolve([CLASSIC_ROW]));

    const res = await aiMatch({
      query: "braids in Hulme",
      geoPoint: null,
      hasConsent: true,
      provider,
      db: FAKE_DB,
      classicSearch,
    });

    expect(res.matchSource).toBe("classic");
    expect(res.results).toHaveLength(1);
    expect(classicSearch).toHaveBeenCalledOnce();
  });

  it("returns matchSource 'ai' when consent is granted and pipeline succeeds", async () => {
    let callCount = 0;
    const provider: LlmProvider = {
      generateObject<T>() {
        callCount += 1;
        if (callCount === 1) {
          return Promise.resolve({
            object: {
              serviceType: "braids",
              locationHint: "Hulme",
              budgetMinorMax: 8000,
              timingHint: null,
              constraints: [],
            } as T,
            usage: { totalTokens: 60 },
          });
        }
        return Promise.resolve({
          object: [
            {
              entityId: "svc_ai_1",
              rank: 1,
              reason: "Hair & Beauty in Hulme from £70.00",
            },
          ] as T,
          usage: { totalTokens: 90 },
        });
      },
      generateText: vi.fn(),
      embed: vi.fn(() => Promise.resolve([Array.from({ length: 1536 }, () => 0.02)])),
    };

    const fakeDb = {
      select: () => ({
        from: () => ({
          innerJoin: () => ({
            innerJoin: () => ({
              innerJoin: () => ({
                where: () => ({
                  orderBy: () => ({
                    limit: () =>
                      Promise.resolve([
                        {
                          serviceId: "svc_ai_1",
                          serviceTitle: "Knotless Braids",
                          serviceDescription: "Neat braids.",
                          priceMinor: 7000,
                          durationMinutes: 180,
                          categorySlug: "hair-beauty",
                          categoryName: "Hair & Beauty",
                          vendorSlug: "crown-braids",
                          vendorName: "Crown Braids",
                          ratingAvgStored: 490,
                          ratingCount: 22,
                          verificationStatus: "verified" as const,
                          vendorLat: 53.46,
                          vendorLng: -2.25,
                          distance: 0.1,
                        },
                      ]),
                  }),
                }),
              }),
            }),
          }),
        }),
      }),
    } as unknown as DbExecutor;

    const classicSearch = vi.fn(() => Promise.resolve([CLASSIC_ROW]));

    const res = await aiMatch({
      query: "knotless braids in Hulme",
      geoPoint: { lat: 53.46, lng: -2.25 },
      hasConsent: true,
      provider,
      db: fakeDb,
      classicSearch,
    });

    expect(res.matchSource).toBe("ai");
    expect(res.results).toHaveLength(1);
    expect(res.results[0]?.reason).toBe("Hair & Beauty in Hulme from £70.00");
    expect(res.parsedQuery?.serviceType).toBe("braids");
    expect(classicSearch).not.toHaveBeenCalled();
  });
});
