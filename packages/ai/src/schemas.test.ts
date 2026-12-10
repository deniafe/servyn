import { describe, expect, it } from "vitest";
import {
  AiMatchResultSchema,
  ParsedQuerySchema,
  RankedCandidateSchema,
} from "./schemas";

describe("AI Match Zod schemas", () => {
  it("parses valid ParsedQuery fixtures and rejects invalid ones", () => {
    const valid = ParsedQuerySchema.safeParse({
      serviceType: "knotless braids",
      locationHint: "Hulme",
      budgetMinorMax: 8000,
      timingHint: "Saturday morning",
      constraints: ["home visit"],
    });
    expect(valid.success).toBe(true);

    const invalid = ParsedQuerySchema.safeParse({
      serviceType: "knotless braids",
      locationHint: "Hulme",
      budgetMinorMax: 80.5, // must be integer pence
      timingHint: null,
      constraints: [],
    });
    expect(invalid.success).toBe(false);
  });

  it("parses valid RankedCandidate and AiMatchResult fixtures and rejects invalid ones", () => {
    const validCandidate = RankedCandidateSchema.safeParse({
      entityId: "svc_123",
      rank: 1,
      reason: "Hair & Beauty in Hulme from £75.00",
    });
    expect(validCandidate.success).toBe(true);

    const validList = AiMatchResultSchema.safeParse([
      { entityId: "svc_123", rank: 1, reason: "Hair & Beauty in Hulme from £75.00" },
    ]);
    expect(validList.success).toBe(true);

    const invalidCandidate = RankedCandidateSchema.safeParse({
      entityId: "",
      rank: 0,
      reason: "x".repeat(201),
    });
    expect(invalidCandidate.success).toBe(false);
  });
});
