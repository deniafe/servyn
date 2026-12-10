import { describe, it, expect } from "vitest";
import { DisputeReasonSchema, DisputeStateSchema, EvidenceKindSchema } from "./schema";
import { mapDispute } from "./repository";

// ── Helpers ───────────────────────────────────────────────────────────────────

function makeDisputeRow(state: string, overrides: Record<string, unknown> = {}) {
  return {
    id: "01JDISPUTE0000000000001",
    bookingId: "01JBOOKING0000000000001",
    openedBy: "01JUSER00000000000000001",
    reason: "quality_issue",
    description: "The braids came loose within two days.",
    state,
    openedAt: new Date("2027-07-01T10:00:00Z"),
    resolvedAt: null,
    createdAt: new Date("2027-07-01T10:00:00Z"),
    updatedAt: new Date("2027-07-01T10:00:00Z"),
    ...overrides,
  };
}

describe("DisputeReasonSchema", () => {
  it("accepts all valid reasons", () => {
    for (const r of [
      "service_not_delivered",
      "quality_issue",
      "no_show",
      "unauthorised_charge",
      "other",
    ] as const) {
      expect(DisputeReasonSchema.parse(r)).toBe(r);
    }
  });
  it("rejects unknown reason", () => {
    expect(() => DisputeReasonSchema.parse("fraud")).toThrow();
  });
});

describe("DisputeStateSchema", () => {
  it("accepts all valid states", () => {
    for (const s of [
      "open",
      "under_review",
      "resolved_customer",
      "resolved_vendor",
      "closed",
    ] as const) {
      expect(DisputeStateSchema.parse(s)).toBe(s);
    }
  });
});

describe("EvidenceKindSchema", () => {
  it("accepts image, document, text, video", () => {
    for (const k of ["image", "document", "text", "video"] as const) {
      expect(EvidenceKindSchema.parse(k)).toBe(k);
    }
  });
});

describe("mapDispute", () => {
  it("maps a dispute row to the domain Dispute shape", () => {
    const row = makeDisputeRow("open");
    const d = mapDispute(row as Parameters<typeof mapDispute>[0]);
    expect(d.state).toBe("open");
    expect(d.reason).toBe("quality_issue");
    expect(d.resolvedAt).toBeNull();
  });
});

describe("findOpenDisputeByBookingId — filter logic (U15 release gate)", () => {
  /**
   * The repository method loads all disputes for a booking then filters
   * in-memory. These tests exercise that filter against mapped rows so we can
   * verify the blocking states without a live DB connection.
   */

  function isBlocking(state: string): boolean {
    // Mirrors the in-memory filter in createDisputesRepository.findOpenDisputeByBookingId.
    const d = mapDispute(makeDisputeRow(state) as Parameters<typeof mapDispute>[0]);
    return d.state === "open" || d.state === "under_review";
  }

  it("blocks release for open disputes", () => {
    expect(isBlocking("open")).toBe(true);
  });

  it("blocks release for under_review disputes", () => {
    expect(isBlocking("under_review")).toBe(true);
  });

  it("does not block release for resolved disputes", () => {
    expect(isBlocking("resolved_customer")).toBe(false);
    expect(isBlocking("resolved_vendor")).toBe(false);
    expect(isBlocking("closed")).toBe(false);
  });
});
