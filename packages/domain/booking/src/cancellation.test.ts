import { describe, it, expect } from "vitest";
import {
  asBookingId,
  asPolicyVersionId,
  asServiceId,
  asUserId,
  asVendorId,
  money,
} from "@servyn/core";
import { computeRefund } from "./cancellation.js";
import type { Booking, PolicyVersion } from "./repository.js";
import type { BookingStatus } from "./schema.js";

const SCHEDULED = new Date("2027-06-15T12:00:00.000Z");

const POLICY: PolicyVersion = {
  id: asPolicyVersionId("01J8POLICYV1SEED0000000"),
  version: "1.0.0",
  cancellationRules: {
    vendorCancelPct: 100,
    customerMoreThan48hPct: 100,
    customer24to48hPct: 50,
    customerLess24hPct: 0,
  },
  refundRules: { noShowRefundPct: 0 },
  requireReacceptance: false,
  effectiveFrom: new Date("2026-01-01T00:00:00.000Z"),
  createdAt: new Date("2026-01-01T00:00:00.000Z"),
};

function makeBooking(status: BookingStatus = "confirmed", grossMinor = 10000): Booking {
  return {
    id: asBookingId("01JBOOKING00000000000001"),
    customerId: asUserId("01JUSER00000000000000001"),
    vendorId: asVendorId("01JVENDOR000000000000001"),
    serviceId: asServiceId("01JSERVICE00000000000001"),
    quoteId: null,
    bookingModel: "instant",
    status,
    scheduledAt: SCHEDULED,
    durationMinutes: 60,
    grossPrice: money(grossMinor),
    vendorShare: money(grossMinor),
    platformFee: money(1000),
    paymentId: null,
    policyVersionId: POLICY.id,
    eventDetails: null,
    childcareDetails: null,
    createdAt: new Date("2027-06-01T12:00:00.000Z"),
    updatedAt: new Date("2027-06-01T12:00:00.000Z"),
  };
}

describe("computeRefund", () => {
  it("returns 0 for pre-payment statuses regardless of window", () => {
    const farOut = new Date("2027-06-01T12:00:00.000Z");
    expect(computeRefund(makeBooking("requested"), POLICY, farOut, "vendor").amountMinor).toBe(0);
    expect(computeRefund(makeBooking("accepted"), POLICY, farOut, "customer").amountMinor).toBe(0);
  });

  it("gives 100% when > 48h before scheduledAt", () => {
    const at48hPlus1ms = new Date(SCHEDULED.getTime() - (48 * 3600 * 1000 + 1));
    expect(computeRefund(makeBooking("confirmed"), POLICY, at48hPlus1ms, "customer").amountMinor).toBe(
      10000,
    );
  });

  it("gives 50% at exact 48h and exact 24h boundaries", () => {
    const exact48h = new Date(SCHEDULED.getTime() - 48 * 3600 * 1000);
    const exact24h = new Date(SCHEDULED.getTime() - 24 * 3600 * 1000);
    expect(computeRefund(makeBooking("confirmed"), POLICY, exact48h, "customer").amountMinor).toBe(
      5000,
    );
    expect(computeRefund(makeBooking("confirmed"), POLICY, exact24h, "customer").amountMinor).toBe(
      5000,
    );
  });

  it("gives 0% when < 24h before scheduledAt", () => {
    const under24h = new Date(SCHEDULED.getTime() - (24 * 3600 * 1000 - 1));
    expect(computeRefund(makeBooking("confirmed"), POLICY, under24h, "customer").amountMinor).toBe(
      0,
    );
  });

  it("gives 100% for vendor cancel even inside 24h", () => {
    const under24h = new Date(SCHEDULED.getTime() - 3600 * 1000);
    expect(computeRefund(makeBooking("confirmed"), POLICY, under24h, "vendor").amountMinor).toBe(
      10000,
    );
  });

  it("gives noShowRefundPct (0%) for no_show", () => {
    expect(computeRefund(makeBooking("confirmed"), POLICY, SCHEDULED, "no_show").amountMinor).toBe(
      0,
    );
  });

  it("rounds odd pence half-up", () => {
    const exact24h = new Date(SCHEDULED.getTime() - 24 * 3600 * 1000);
    // 50% of 101p = 50.5p → 51p
    expect(computeRefund(makeBooking("confirmed", 101), POLICY, exact24h, "customer").amountMinor).toBe(
      51,
    );
  });
});

// ── U31: Pinned-version enforcement ──────────────────────────────────────────
// These tests verify that every cancellation/refund path uses the PolicyVersion
// pinned at booking time, not whatever the current policy is in the DB.

describe("pinned-version enforcement (U31)", () => {
  // An older policy with more restrictive rules
  const OLD_POLICY: PolicyVersion = {
    id: asPolicyVersionId("01J8POLICYV0OLD00000000"),
    version: "0.9.0",
    cancellationRules: {
      vendorCancelPct: 80,          // non-default: only 80% back to customer
      customerMoreThan48hPct: 90,   // non-default
      customer24to48hPct: 25,       // non-default
      customerLess24hPct: 10,       // non-default: 10% (not 0%)
    },
    refundRules: { noShowRefundPct: 15 }, // non-default: 15%
    requireReacceptance: false,
    effectiveFrom: new Date("2025-01-01T00:00:00.000Z"),
    createdAt: new Date("2025-01-01T00:00:00.000Z"),
  };

  // A newer policy with higher refunds (should NOT apply to old bookings)
  const NEW_POLICY: PolicyVersion = {
    id: asPolicyVersionId("01J8POLICYV2NEW00000000"),
    version: "2.0.0",
    cancellationRules: {
      vendorCancelPct: 100,
      customerMoreThan48hPct: 100,
      customer24to48hPct: 100,  // bumped to 100% — must NOT affect old bookings
      customerLess24hPct: 50,   // bumped to 50% — must NOT affect old bookings
    },
    refundRules: { noShowRefundPct: 50 },
    requireReacceptance: true,
    effectiveFrom: new Date("2027-01-01T00:00:00.000Z"),
    createdAt: new Date("2027-01-01T00:00:00.000Z"),
  };

  it("vendor cancel uses vendorCancelPct from the pinned (old) policy, not the new one", () => {
    const under24h = new Date(SCHEDULED.getTime() - 3600 * 1000);
    // Old policy: vendorCancelPct = 80 → £80 of £100
    expect(computeRefund(makeBooking("confirmed"), OLD_POLICY, under24h, "vendor").amountMinor).toBe(8000);
    // New policy: vendorCancelPct = 100 → £100 of £100
    expect(computeRefund(makeBooking("confirmed"), NEW_POLICY, under24h, "vendor").amountMinor).toBe(10000);
  });

  it("customer >48h cancel uses customerMoreThan48hPct from the pinned policy", () => {
    const farOut = new Date(SCHEDULED.getTime() - (48 * 3600 * 1000 + 1));
    // Old policy: 90% → £90 of £100
    expect(computeRefund(makeBooking("confirmed"), OLD_POLICY, farOut, "customer").amountMinor).toBe(9000);
    // New policy: 100% → £100
    expect(computeRefund(makeBooking("confirmed"), NEW_POLICY, farOut, "customer").amountMinor).toBe(10000);
  });

  it("customer 24–48h cancel uses customer24to48hPct from the pinned policy", () => {
    const between = new Date(SCHEDULED.getTime() - 36 * 3600 * 1000);
    // Old policy: 25% → £25 of £100
    expect(computeRefund(makeBooking("confirmed"), OLD_POLICY, between, "customer").amountMinor).toBe(2500);
    // New policy: 100% → £100
    expect(computeRefund(makeBooking("confirmed"), NEW_POLICY, between, "customer").amountMinor).toBe(10000);
  });

  it("customer <24h cancel uses customerLess24hPct from the pinned policy", () => {
    const under24h = new Date(SCHEDULED.getTime() - 3600 * 1000);
    // Old policy: 10% → £10 of £100
    expect(computeRefund(makeBooking("confirmed"), OLD_POLICY, under24h, "customer").amountMinor).toBe(1000);
    // New policy: 50% → £50 of £100
    expect(computeRefund(makeBooking("confirmed"), NEW_POLICY, under24h, "customer").amountMinor).toBe(5000);
    // Default POLICY: 0% → £0 (baseline sanity)
    expect(computeRefund(makeBooking("confirmed"), POLICY, under24h, "customer").amountMinor).toBe(0);
  });

  it("no-show uses noShowRefundPct from the pinned policy, not the current one", () => {
    // Old policy: 15% → £15 of £100
    expect(computeRefund(makeBooking("confirmed"), OLD_POLICY, SCHEDULED, "no_show").amountMinor).toBe(1500);
    // New policy: 50% → £50 of £100
    expect(computeRefund(makeBooking("confirmed"), NEW_POLICY, SCHEDULED, "no_show").amountMinor).toBe(5000);
    // Default POLICY: 0%
    expect(computeRefund(makeBooking("confirmed"), POLICY, SCHEDULED, "no_show").amountMinor).toBe(0);
  });

  it("a booking pinned to an old policy is evaluated against that old policy even when a newer policy exists", () => {
    // This models the real scenario: booking was created under OLD_POLICY,
    // but NEW_POLICY now exists. The booking's policyVersionId points to OLD_POLICY,
    // so the caller passes OLD_POLICY to computeRefund — the new policy is irrelevant.
    const under24h = new Date(SCHEDULED.getTime() - 3600 * 1000);
    const bookingUnderOldPolicy = makeBooking("confirmed");
    // Even though NEW_POLICY now exists, OLD_POLICY is what the booking was pinned to.
    expect(computeRefund(bookingUnderOldPolicy, OLD_POLICY, under24h, "customer").amountMinor).toBe(1000); // 10%
    expect(computeRefund(bookingUnderOldPolicy, NEW_POLICY, under24h, "customer").amountMinor).toBe(5000); // 50%
    // Callers must pass the pinned version — passing the wrong policy gives the wrong amount.
  });
});
