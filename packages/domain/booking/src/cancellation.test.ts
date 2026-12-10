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
