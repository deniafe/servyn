import { describe, it, expect } from "vitest";
import {
  asBookingId,
  asPolicyVersionId,
  asServiceId,
  asUserId,
  asVendorId,
  money,
} from "@servyn/core";
import { transition, type BookingFsmEvent } from "./booking-fsm.js";
import type { Booking, PolicyVersion } from "./repository.js";
import type { BookingStatus } from "./schema.js";

const SCHEDULED = new Date("2027-06-15T12:00:00.000Z");
const NOW_BEFORE_48H = new Date("2027-06-10T12:00:00.000Z");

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

function makeBooking(status: BookingStatus): Booking {
  return {
    id: asBookingId("01JBOOKING00000000000001"),
    customerId: asUserId("01JUSER00000000000000001"),
    vendorId: asVendorId("01JVENDOR000000000000001"),
    serviceId: asServiceId("01JSERVICE00000000000001"),
    quoteId: null,
    bookingModel: "request",
    status,
    scheduledAt: SCHEDULED,
    durationMinutes: 60,
    grossPrice: money(10000),
    vendorShare: money(10000),
    platformFee: money(1000),
    paymentId: null,
    policyVersionId: POLICY.id,
    eventDetails: null,
    childcareDetails: null,
    createdAt: NOW_BEFORE_48H,
    updatedAt: NOW_BEFORE_48H,
  };
}

describe("booking-fsm transition()", () => {
  it("supports all legal forward transitions", () => {
    expect(transition(makeBooking("requested"), { type: "create_requested" }, POLICY).ok).toBe(true);
    expect(
      transition(makeBooking("accepted"), { type: "create_awaiting_payment", model: "instant" }, POLICY).ok,
    ).toBe(true);

    const accepted = transition(makeBooking("requested"), { type: "vendor_accept" }, POLICY);
    expect(accepted.ok && accepted.value.status).toBe("accepted");

    const declined = transition(makeBooking("requested"), { type: "vendor_decline" }, POLICY);
    expect(declined.ok && declined.value.status).toBe("declined");

    const confirmed = transition(
      makeBooking("accepted"),
      { type: "payment_captured", capturedVia: "test_mode" },
      POLICY,
    );
    expect(confirmed.ok && confirmed.value.status).toBe("confirmed");

    const inProg = transition(makeBooking("confirmed"), { type: "start_service" }, POLICY);
    expect(inProg.ok && inProg.value.status).toBe("in_progress");

    const vComplete = transition(makeBooking("in_progress"), { type: "mark_complete" }, POLICY);
    expect(vComplete.ok && vComplete.value.status).toBe("vendor_complete");

    const done = transition(
      makeBooking("vendor_complete"),
      { type: "customer_confirm_complete" },
      POLICY,
    );
    expect(done.ok && done.value.status).toBe("completed");
  });

  it("supports dispute and refund settlement transitions", () => {
    const d1 = transition(makeBooking("vendor_complete"), { type: "open_dispute" }, POLICY);
    expect(d1.ok && d1.value.status).toBe("disputed");

    const d2 = transition(makeBooking("completed"), { type: "open_dispute" }, POLICY);
    expect(d2.ok && d2.value.status).toBe("disputed");

    const rel = transition(makeBooking("disputed"), { type: "resolve_release" }, POLICY);
    expect(rel.ok && rel.value.status).toBe("completed");

    const ref = transition(makeBooking("disputed"), { type: "resolve_refund" }, POLICY);
    expect(ref.ok && ref.value.status).toBe("refunded");

    const settled = transition(makeBooking("cancelled"), { type: "refund_settled" }, POLICY);
    expect(settled.ok && settled.value.status).toBe("refunded");
  });

  it("attaches computed refund on cancellation and no_show events", () => {
    const prePayCancel = transition(
      makeBooking("accepted"),
      { type: "customer_cancel", cancelledAt: NOW_BEFORE_48H },
      POLICY,
    );
    expect(prePayCancel.ok).toBe(true);
    if (prePayCancel.ok) expect(prePayCancel.value.refund?.amountMinor).toBe(0);

    const paidCancel = transition(
      makeBooking("confirmed"),
      { type: "customer_cancel", cancelledAt: NOW_BEFORE_48H },
      POLICY,
    );
    expect(paidCancel.ok).toBe(true);
    if (paidCancel.ok) expect(paidCancel.value.refund?.amountMinor).toBe(10000);

    const vendorCancel = transition(
      makeBooking("confirmed"),
      { type: "vendor_cancel", cancelledAt: NOW_BEFORE_48H },
      POLICY,
    );
    expect(vendorCancel.ok).toBe(true);
    if (vendorCancel.ok) expect(vendorCancel.value.refund?.amountMinor).toBe(10000);

    const noShow = transition(
      makeBooking("confirmed"),
      { type: "no_show", at: SCHEDULED },
      POLICY,
    );
    expect(noShow.ok).toBe(true);
    if (noShow.ok) expect(noShow.value.refund?.amountMinor).toBe(0);
  });

  it("carries scheduledAt on reschedule_confirmed without changing status", () => {
    const newTime = new Date("2027-06-20T14:00:00.000Z");
    const prop = transition(
      makeBooking("confirmed"),
      { type: "reschedule_proposed", proposedAt: newTime },
      POLICY,
    );
    expect(prop.ok && prop.value.status).toBe("confirmed");

    const conf = transition(
      makeBooking("confirmed"),
      { type: "reschedule_confirmed", newScheduledAt: newTime },
      POLICY,
    );
    expect(conf.ok).toBe(true);
    if (conf.ok) {
      expect(conf.value.status).toBe("confirmed");
      expect(conf.value.scheduledAt?.toISOString()).toBe(newTime.toISOString());
    }
  });

  it("completes a vendor_complete booking via the 48h auto-release timer (U15)", () => {
    const res = transition(makeBooking("vendor_complete"), { type: "auto_release_complete" }, POLICY);
    expect(res.ok).toBe(true);
    if (res.ok) expect(res.value.status).toBe("completed");
  });

  it("rejects every illegal (status, event) pair with INVALID_STATE_TRANSITION", () => {
    const allStatuses: BookingStatus[] = [
      "requested",
      "accepted",
      "declined",
      "confirmed",
      "in_progress",
      "vendor_complete",
      "completed",
      "cancelled",
      "disputed",
      "under_review",
      "refunded",
    ];
    const events: BookingFsmEvent[] = [
      { type: "vendor_accept" },
      { type: "payment_captured", capturedVia: "test_mode" },
      { type: "start_service" },
      { type: "mark_complete" },
      { type: "customer_confirm_complete" },
      { type: "auto_release_complete" },
    ];
    const allowedPairs = new Set([
      "requested:vendor_accept",
      "accepted:payment_captured",
      "confirmed:start_service",
      "confirmed:mark_complete",
      "in_progress:mark_complete",
      "vendor_complete:customer_confirm_complete",
      "vendor_complete:auto_release_complete",
    ]);

    for (const status of allStatuses) {
      for (const ev of events) {
        const key = `${status}:${ev.type}`;
        const res = transition(makeBooking(status), ev, POLICY);
        if (allowedPairs.has(key)) {
          expect(res.ok).toBe(true);
        } else {
          expect(res.ok).toBe(false);
          if (!res.ok) expect(res.error.code).toBe("INVALID_STATE_TRANSITION");
        }
      }
    }
  });

  it("allows admin_override from any status to any valid BookingStatus", () => {
    const allStatuses: BookingStatus[] = [
      "requested",
      "accepted",
      "declined",
      "confirmed",
      "in_progress",
      "vendor_complete",
      "completed",
      "cancelled",
      "disputed",
      "under_review",
      "refunded",
    ];
    for (const from of allStatuses) {
      for (const to of allStatuses) {
        const res = transition(
          makeBooking(from),
          { type: "admin_override", targetStatus: to },
          POLICY,
        );
        expect(res.ok).toBe(true);
        if (res.ok) expect(res.value.status).toBe(to);
      }
    }
  });
});
