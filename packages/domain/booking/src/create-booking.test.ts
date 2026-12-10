import { describe, it, expect } from "vitest";
import type { DbExecutor } from "@servyn/db";
import {
  asBookingId,
  asPolicyVersionId,
  asServiceId,
  asUserId,
  asVendorId,
  money,
} from "@servyn/core";
import { createBookingWithEvent, type BookableService } from "./create-booking.js";

const CUSTOMER = asUserId("01JUSER00000000000000001");
const VENDOR = asVendorId("01JVENDOR000000000000001");
const SERVICE_ID = asServiceId("01JSERVICE00000000000001");
const POLICY_ID = asPolicyVersionId("01J8POLICYV1SEED0000000");

function makeService(bookingModel: "request" | "instant" | "quote"): BookableService {
  return {
    id: SERVICE_ID,
    vendorId: VENDOR,
    title: "Knotless Braids",
    durationMinutes: 60,
    priceMinor: 8500,
    addOns: [],
    bookingModel,
    leadTimeMinutes: 0,
    bufferMinutes: 0,
  };
}

function createFakeExecutor(opts: {
  rules: unknown[];
  exceptions?: unknown[];
  existingBookings?: unknown[];
  insertedBooking: unknown;
}) {
  const ops: Array<{ op: string; values?: unknown }> = [];
  let selectIdx = 0;
  let insertIdx = 0;
  const selectResults = [
    opts.rules,
    opts.exceptions ?? [],
    opts.existingBookings ?? [],
  ];
  const eventRow = {
    id: "01JEVENT0000000000000001",
    bookingId: "01JBOOKING00000000000001",
    status: "accepted",
    actorId: "01JUSER00000000000000001",
    at: Date.now(),
    metadata: null,
  };
  const insertResults = [[opts.insertedBooking], [eventRow]];

  const chain = (op: string, resolve: () => unknown): unknown => {
    ops.push({ op });
    const handler: ProxyHandler<object> = {
      get(_t, prop) {
        if (prop === "then") return (res: (v: unknown) => unknown) => res(resolve());
        if (prop === "values") {
          return (v: unknown) => {
            ops[ops.length - 1] = { op, values: v };
            return new Proxy({}, handler);
          };
        }
        return () => new Proxy({}, handler);
      },
    };
    return new Proxy({}, handler);
  };

  const executor = {
    execute: () => {
      ops.push({ op: "execute" });
      return Promise.resolve([]);
    },
    select: () => chain("select", () => selectResults[selectIdx++] ?? []),
    insert: () => chain("insert", () => insertResults[insertIdx++] ?? []),
  } as unknown as DbExecutor;

  return { executor, ops };
}

describe("createBookingWithEvent", () => {
  const SCHEDULED = new Date("2027-06-15T10:00:00.000Z"); // Tuesday (weekday 2)
  const NOW = new Date("2027-06-10T10:00:00.000Z");
  const BASE_ROW = {
    id: asBookingId("01JBOOKING00000000000001"),
    customerId: CUSTOMER,
    vendorId: VENDOR,
    serviceId: SERVICE_ID,
    quoteId: null,
    bookingModel: "instant" as const,
    status: "accepted" as const,
    scheduledAt: SCHEDULED,
    durationMinutes: 60,
    grossPriceMinor: 8500,
    vendorShareMinor: 8500,
    platformFeeMinor: 850,
    paymentId: null,
    policyVersionId: POLICY_ID,
    eventDetails: null,
    createdAt: NOW,
    updatedAt: NOW,
  };

  it("acquires advisory lock, validates slot, pins policy & fees, and inserts booking + event", async () => {
    const { executor, ops } = createFakeExecutor({
      rules: [
        {
          id: "rule_1",
          vendorId: VENDOR,
          weekday: 2,
          start: "09:00",
          end: "17:00",
          effectiveFrom: null,
          effectiveTo: null,
          createdAt: NOW,
        },
      ],
      insertedBooking: BASE_ROW,
    });

    const booking = await createBookingWithEvent(executor, {
      customerId: CUSTOMER,
      service: makeService("instant"),
      scheduledAt: SCHEDULED,
      selectedAddOns: [],
      eventDetails: null,
      fee: { gross: money(8500), platformFee: money(850), vendorShare: money(8500) },
      policyVersionId: POLICY_ID,
      nowUtc: NOW,
    });

    expect(booking.status).toBe("accepted");
    expect(booking.policyVersionId).toBe(POLICY_ID);
    expect(ops[0]?.op).toBe("execute"); // pg_advisory_xact_lock
    expect(ops.filter((o) => o.op === "insert")).toHaveLength(2); // bookings + booking_events
  });

  it("rejects with slot_taken (409) when no slot is available", async () => {
    const { executor } = createFakeExecutor({
      rules: [], // no working hours on Tuesday
      insertedBooking: BASE_ROW,
    });

    await expect(
      createBookingWithEvent(executor, {
        customerId: CUSTOMER,
        service: makeService("request"),
        scheduledAt: SCHEDULED,
        selectedAddOns: [],
        eventDetails: null,
        fee: { gross: money(8500), platformFee: money(850), vendorShare: money(8500) },
        policyVersionId: POLICY_ID,
        nowUtc: NOW,
      }),
    ).rejects.toThrow("slot has just been taken");
  });

  it("bypasses slot validation for quote-model bookings", async () => {
    const { executor, ops } = createFakeExecutor({
      rules: [],
      insertedBooking: { ...BASE_ROW, bookingModel: "quote" as const },
    });

    const booking = await createBookingWithEvent(executor, {
      customerId: CUSTOMER,
      service: makeService("quote"),
      scheduledAt: SCHEDULED,
      selectedAddOns: [],
      eventDetails: null,
      fee: { gross: money(8500), platformFee: money(850), vendorShare: money(8500) },
      policyVersionId: POLICY_ID,
      nowUtc: NOW,
    });

    expect(booking.bookingModel).toBe("quote");
    expect(ops.filter((o) => o.op === "insert")).toHaveLength(2);
  });
});
