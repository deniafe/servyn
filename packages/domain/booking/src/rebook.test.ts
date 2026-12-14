import { describe, it, expect } from "vitest";
import {
  asBookingId,
  asPolicyVersionId,
  asServiceId,
  asUserId,
  asVendorId,
  money,
} from "@servyn/core";
import { buildRebookDraft } from "./rebook.js";
import type { Booking } from "./repository.js";
import type { BookingStatus } from "./schema.js";

function makeBooking(status: BookingStatus): Booking {
  const now = new Date("2027-01-01T00:00:00.000Z");
  return {
    id: asBookingId("01JBOOKING00000000000001"),
    customerId: asUserId("01JUSER00000000000000001"),
    vendorId: asVendorId("01JVENDOR000000000000001"),
    serviceId: asServiceId("01JSERVICE00000000000001"),
    quoteId: null,
    bookingModel: "instant",
    status,
    scheduledAt: now,
    durationMinutes: 60,
    grossPrice: money(5000),
    vendorShare: money(5000),
    platformFee: money(500),
    paymentId: null,
    policyVersionId: asPolicyVersionId("01J8POLICYV1SEED0000000"),
    eventDetails: {
      notes: "Back entrance",
      selectedAddOns: [{ id: "addon-1", quantity: 2 }],
    },
    childcareDetails: null,
    createdAt: now,
    updatedAt: now,
  };
}

const ACTIVE_SERVICE = {
  id: "01JSERVICE00000000000001",
  vendorId: "01JVENDOR000000000000001",
  title: "Knotless Braids",
  priceMinor: 8500,
  listingStatus: "active",
};

describe("buildRebookDraft", () => {
  it("rejects non-completed bookings", () => {
    const res = buildRebookDraft(makeBooking("confirmed"), ACTIVE_SERVICE, false);
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.code).toBe("no_longer_available");
  });

  it("returns no_longer_available when service is null or inactive", () => {
    expect(buildRebookDraft(makeBooking("completed"), null, false).ok).toBe(false);
    expect(
      buildRebookDraft(
        makeBooking("completed"),
        { ...ACTIVE_SERVICE, listingStatus: "paused" },
        false,
      ).ok,
    ).toBe(false);
  });

  it("returns no_longer_available when vendor is suspended", () => {
    const res = buildRebookDraft(makeBooking("completed"), ACTIVE_SERVICE, true);
    expect(res.ok).toBe(false);
  });

  it("returns prefilled draft with previousAddOns and notes for completed booking", () => {
    const res = buildRebookDraft(makeBooking("completed"), ACTIVE_SERVICE, false);
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.draft.serviceId).toBe(ACTIVE_SERVICE.id);
      expect(res.draft.previousAddOns).toEqual([{ id: "addon-1", quantity: 2 }]);
      expect(res.draft.eventDetailsTemplate?.notes).toBe("Back entrance");
    }
  });
});
