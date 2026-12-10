import { describe, it, expect } from "vitest";
import {
  ConnectStatusDtoSchema,
  EarningsSummaryDtoSchema,
  TransactionItemDtoSchema,
} from "./payments.js";

describe("ConnectStatusDtoSchema", () => {
  it("parses disconnected state", () => {
    const r = ConnectStatusDtoSchema.parse({ connected: false });
    expect(r.connected).toBe(false);
    expect(r.chargesEnabled).toBeUndefined();
  });

  it("parses fully connected state", () => {
    const r = ConnectStatusDtoSchema.parse({
      connected: true,
      chargesEnabled: true,
      payoutsEnabled: true,
      detailsSubmitted: true,
      requirementsCurrentlyDue: [],
    });
    expect(r.connected).toBe(true);
    expect(r.chargesEnabled).toBe(true);
    expect(r.requirementsCurrentlyDue).toEqual([]);
  });

  it("parses partial state (requirements outstanding)", () => {
    const r = ConnectStatusDtoSchema.parse({
      connected: true,
      chargesEnabled: false,
      payoutsEnabled: false,
      detailsSubmitted: true,
      requirementsCurrentlyDue: ["individual.verification.document"],
    });
    expect(r.requirementsCurrentlyDue).toHaveLength(1);
  });
});

describe("EarningsSummaryDtoSchema", () => {
  it("parses a zero-earnings summary", () => {
    const r = EarningsSummaryDtoSchema.parse({
      heldMinor: 0,
      releasableMinor: 0,
      releasedMinor: 0,
      refundedMinor: 0,
      platformFeesMinor: 0,
      pendingCount: 0,
      releasedCount: 0,
    });
    expect(r.heldMinor).toBe(0);
  });

  it("parses a real summary", () => {
    const r = EarningsSummaryDtoSchema.parse({
      heldMinor: 5000,
      releasableMinor: 2500,
      releasedMinor: 12000,
      refundedMinor: 1000,
      platformFeesMinor: 1200,
      pendingCount: 2,
      releasedCount: 4,
    });
    expect(r.releasedMinor).toBe(12000);
    expect(r.releasedCount).toBe(4);
  });

  it("rejects non-integer values", () => {
    expect(() =>
      EarningsSummaryDtoSchema.parse({
        heldMinor: 50.5,
        releasableMinor: 0,
        releasedMinor: 0,
        refundedMinor: 0,
        platformFeesMinor: 0,
        pendingCount: 0,
        releasedCount: 0,
      }),
    ).toThrow();
  });
});

describe("TransactionItemDtoSchema", () => {
  it("parses a held transaction", () => {
    const r = TransactionItemDtoSchema.parse({
      id: "01JXXXXX",
      bookingId: "01JBOOKING",
      serviceTitle: "Wedding photography",
      amountMinor: 50000,
      vendorShareMinor: 45000,
      platformFeeMinor: 5000,
      state: "held",
      heldAt: "2025-01-01T12:00:00.000Z",
      releasedAt: null,
      releaseBasis: null,
      autoReleaseAt: null,
    });
    expect(r.state).toBe("held");
    expect(r.heldAt).toBe("2025-01-01T12:00:00.000Z");
  });

  it("parses a released transaction", () => {
    const r = TransactionItemDtoSchema.parse({
      id: "01JXXXXX",
      bookingId: "01JBOOKING",
      serviceTitle: "Hair styling",
      amountMinor: 11000,
      vendorShareMinor: 10000,
      platformFeeMinor: 1000,
      state: "released",
      heldAt: "2025-01-01T12:00:00.000Z",
      releasedAt: "2025-01-03T14:00:00.000Z",
      releaseBasis: "auto_48h",
      autoReleaseAt: null,
    });
    expect(r.releaseBasis).toBe("auto_48h");
    expect(r.releasedAt).toBeTruthy();
  });

  it("rejects invalid payment state", () => {
    expect(() =>
      TransactionItemDtoSchema.parse({
        id: "01J",
        bookingId: null,
        serviceTitle: null,
        amountMinor: 1000,
        vendorShareMinor: 900,
        platformFeeMinor: 100,
        state: "unknown_state",
        heldAt: null,
        releasedAt: null,
        releaseBasis: null,
      }),
    ).toThrow();
  });
});
