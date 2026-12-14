import { describe, it, expect } from "vitest";
import {
  CancellationRuleSchema,
  RefundRuleSchema,
  EventDetailsSchema,
  QuoteRequestSchema,
} from "./schema.js";
import { mapBooking, mapPolicyVersion, createBookingRepository } from "./repository.js";
import type { DbExecutor } from "@servyn/db";
import { asVendorId, asAvailabilityRuleId, asAvailabilityExceptionId } from "@servyn/core";

/** Chainable fake drizzle executor that records operations and resolves queued results. */
function createFakeExecutor(selectResults: unknown[][] = [], returningRows: unknown[] = []) {
  const ops: Array<{ op: string; values?: unknown }> = [];
  let selectIdx = 0;
  const chain = (op: string, resolve: () => unknown, values?: unknown): unknown => {
    ops.push({ op, values });
    const handler: ProxyHandler<object> = {
      get(_t, prop) {
        if (prop === "then") {
          return (res: (v: unknown) => unknown) => res(resolve());
        }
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
    delete: () => chain("delete", () => returningRows),
    insert: () => chain("insert", () => returningRows),
    select: () => chain("select", () => selectResults[selectIdx++] ?? []),
  };
  return { executor: executor as unknown as DbExecutor, ops };
}

const VENDOR = asVendorId("01J00000000000000000000003");

describe("availability rule CRUD", () => {
  it("upsertWeekdayRule deletes then inserts a window", async () => {
    const { executor, ops } = createFakeExecutor();
    await createBookingRepository(executor).upsertWeekdayRule(VENDOR, 1, {
      start: "09:00",
      end: "17:00",
    });
    expect(ops.map((o) => o.op)).toEqual(["delete", "insert"]);
    expect(ops[1]?.values).toMatchObject({ weekday: 1, start: "09:00", end: "17:00" });
  });

  it("upsertWeekdayRule with null window only deletes", async () => {
    const { executor, ops } = createFakeExecutor();
    await createBookingRepository(executor).upsertWeekdayRule(VENDOR, 2, null);
    expect(ops.map((o) => o.op)).toEqual(["delete"]);
  });

  it("deleteAvailabilityRule and deleteAvailabilityRulesByVendorAndWeekday issue deletes", async () => {
    const { executor, ops } = createFakeExecutor();
    const repo = createBookingRepository(executor);
    await repo.deleteAvailabilityRule(asAvailabilityRuleId("r1"));
    await repo.deleteAvailabilityRulesByVendorAndWeekday(VENDOR, 3);
    expect(ops.map((o) => o.op)).toEqual(["delete", "delete"]);
  });

  it("replaceAllWeekdayRules deletes then inserts every rule", async () => {
    const { executor, ops } = createFakeExecutor();
    await createBookingRepository(executor).replaceAllWeekdayRules(VENDOR, [
      { weekday: 1, start: "09:00", end: "17:00" },
      { weekday: 2, start: "10:00", end: "16:00" },
    ]);
    expect(ops.map((o) => o.op)).toEqual(["delete", "insert"]);
    expect(ops[1]?.values).toHaveLength(2);
  });

  it("replaceAllWeekdayRules with no rules only deletes", async () => {
    const { executor, ops } = createFakeExecutor();
    await createBookingRepository(executor).replaceAllWeekdayRules(VENDOR, []);
    expect(ops.map((o) => o.op)).toEqual(["delete"]);
  });
});

describe("availability exception CRUD", () => {
  it("insertAvailabilityExceptions maps returned rows", async () => {
    const date = new Date("2027-01-05T00:00:00.000Z");
    const { executor } = createFakeExecutor([], [
      {
        id: "e1",
        vendorId: VENDOR,
        date,
        kind: "unavailable",
        start: null,
        end: null,
        createdAt: date,
      },
    ]);
    const result = await createBookingRepository(executor).insertAvailabilityExceptions([
      { vendorId: VENDOR, date, kind: "unavailable" },
    ]);
    expect(result).toHaveLength(1);
    expect(result[0]?.kind).toBe("unavailable");
  });

  it("insertAvailabilityExceptions with empty input does nothing", async () => {
    const { executor, ops } = createFakeExecutor();
    const result = await createBookingRepository(executor).insertAvailabilityExceptions([]);
    expect(result).toEqual([]);
    expect(ops).toHaveLength(0);
  });

  it("deleteAvailabilityException is vendor-scoped and returns the deleted date", async () => {
    const date = new Date("2027-01-05T00:00:00.000Z");
    const { executor, ops } = createFakeExecutor([], [{ date }]);
    const result = await createBookingRepository(executor).deleteAvailabilityException(
      asAvailabilityExceptionId("e1"),
      VENDOR,
    );
    expect(ops.map((o) => o.op)).toEqual(["delete"]);
    expect(result).toBe("2027-01-05");
  });

  it("deleteAvailabilityException returns null when nothing matched (other vendor / unknown id)", async () => {
    const { executor } = createFakeExecutor([], []);
    const result = await createBookingRepository(executor).deleteAvailabilityException(
      asAvailabilityExceptionId("nope"),
      VENDOR,
    );
    expect(result).toBeNull();
  });
});

describe("findConflictingBookings", () => {
  it("returns zero for no dates", async () => {
    const { executor } = createFakeExecutor();
    const r = await createBookingRepository(executor).findConflictingBookings(VENDOR, []);
    expect(r).toEqual({ count: 0, earliestDate: null });
  });

  it("returns zero when no bookings match", async () => {
    const { executor } = createFakeExecutor([[]]);
    const r = await createBookingRepository(executor).findConflictingBookings(VENDOR, [
      "2027-01-05",
    ]);
    expect(r).toEqual({ count: 0, earliestDate: null });
  });

  it("counts matching bookings and reports the earliest date", async () => {
    const { executor } = createFakeExecutor([
      [
        { scheduledAt: new Date("2027-01-05T10:00:00.000Z") },
        { scheduledAt: new Date("2027-01-06T10:00:00.000Z") },
        { scheduledAt: new Date("2027-01-07T10:00:00.000Z") },
      ],
    ]);
    const r = await createBookingRepository(executor).findConflictingBookings(VENDOR, [
      "2027-01-05",
      "2027-01-06",
    ]);
    expect(r.count).toBe(2);
    expect(r.earliestDate).toBe("2027-01-05");
  });
});

describe("CancellationRuleSchema", () => {
  it("parses valid cancellation rules", () => {
    const raw = {
      vendorCancelPct: 100,
      customerMoreThan48hPct: 100,
      customer24to48hPct: 50,
      customerLess24hPct: 0,
    };
    const result = CancellationRuleSchema.parse(raw);
    expect(result.vendorCancelPct).toBe(100);
    expect(result.customerLess24hPct).toBe(0);
  });

  it("rejects percentages above 100", () => {
    expect(() =>
      CancellationRuleSchema.parse({
        vendorCancelPct: 101,
        customerMoreThan48hPct: 100,
        customer24to48hPct: 50,
        customerLess24hPct: 0,
      }),
    ).toThrow();
  });
});

describe("RefundRuleSchema", () => {
  it("parses valid refund rule", () => {
    const result = RefundRuleSchema.parse({ noShowRefundPct: 0 });
    expect(result.noShowRefundPct).toBe(0);
  });
});

describe("EventDetailsSchema", () => {
  it("parses partial event details", () => {
    const result = EventDetailsSchema.parse({ guestCount: 50 });
    expect(result.guestCount).toBe(50);
    expect(result.venue).toBeUndefined();
  });

  it("parses empty object (all optional)", () => {
    expect(EventDetailsSchema.parse({})).toEqual({});
  });
});

describe("QuoteRequestSchema", () => {
  it("requires description", () => {
    expect(() => QuoteRequestSchema.parse({})).toThrow();
  });

  it("parses a valid request", () => {
    const result = QuoteRequestSchema.parse({
      description: "Birthday party for 50 guests",
      budget: 100000,
    });
    expect(result.description).toContain("Birthday");
  });
});

describe("Booking mappers", () => {
  it("maps BookingRow integer minor units to Money and validates jsonb eventDetails", () => {
    const now = new Date();
    const booking = mapBooking({
      id: "01J00000000000000000000001",
      customerId: "01J00000000000000000000002",
      vendorId: "01J00000000000000000000003",
      serviceId: "01J00000000000000000000004",
      quoteId: null,
      bookingModel: "instant",
      status: "confirmed",
      scheduledAt: now,
      durationMinutes: 60,
      grossPriceMinor: 5000,
      vendorShareMinor: 4500,
      platformFeeMinor: 500,
      paymentId: "01J00000000000000000000005",
      policyVersionId: "01J00000000000000000000006",
      eventDetails: { guestCount: 25, venue: "Manchester" },
      childcareDetails: null,
      createdAt: now,
      updatedAt: now,
    });
    expect(booking.grossPrice.amountMinor).toBe(5000);
    expect(booking.vendorShare.amountMinor).toBe(4500);
    expect(booking.platformFee.amountMinor).toBe(500);
    expect(booking.eventDetails?.guestCount).toBe(25);
  });

  it("maps PolicyVersionRow jsonb rules", () => {
    const now = new Date();
    const policy = mapPolicyVersion({
      id: "01J00000000000000000000001",
      version: "2026-11-v1",
      cancellationRules: {
        vendorCancelPct: 100,
        customerMoreThan48hPct: 100,
        customer24to48hPct: 50,
        customerLess24hPct: 0,
      },
      refundRules: { noShowRefundPct: 0 },
      requireReacceptance: false,
      effectiveFrom: now,
      createdAt: now,
    });
    expect(policy.cancellationRules.customer24to48hPct).toBe(50);
    expect(policy.refundRules.noShowRefundPct).toBe(0);
  });
});

describe("createBookingRepository vendor booking queries", () => {
  it("masks customer surname to last initial and surfaces conversationId/disputeId", async () => {
    const { vi } = await import("vitest");
    const { asVendorId } = await import("@servyn/core");
    const { createBookingRepository } = await import("./repository.js");

    const now = new Date("2026-12-12T10:00:00.000Z");
    const limitMock = vi.fn().mockResolvedValue([
      {
        id: "bk-1",
        status: "confirmed",
        scheduledAt: now,
        durationMinutes: 60,
        grossMinor: 5000,
        platformFeeMinor: 500,
        vendorShareMinor: 4500,
        notes: "Bring clips",
        childcareDetails: null,
        serviceTitle: "Silk Press",
        customerDisplayName: "Amara Mensah",
        paymentState: "held",
        autoReleaseAt: now,
        conversationId: "conv-1",
        disputeId: null,
      },
    ]);
    const orderByMock = vi.fn().mockReturnValue({ limit: limitMock });
    const whereMock = vi.fn().mockReturnValue({ orderBy: orderByMock });
    const chain = {
      leftJoin: vi.fn(),
      where: whereMock,
    };
    chain.leftJoin.mockReturnValue(chain);
    const fromMock = vi.fn().mockReturnValue(chain);
    const selectMock = vi.fn().mockReturnValue({ from: fromMock });

    const repo = createBookingRepository({ select: selectMock } as never);
    const result = await repo.listBookingsForVendor(asVendorId("vendor-1"), { limit: 10 });

    expect(result.items).toHaveLength(1);
    expect(result.items[0]?.customerDisplayName).toBe("Amara M.");
    expect(result.items[0]?.conversationId).toBe("conv-1");
    expect(result.nextCursor).toBeNull();
  });

  it("getBookingForVendor returns null when booking is not found", async () => {
    const { vi } = await import("vitest");
    const { asVendorId, asBookingId } = await import("@servyn/core");
    const { createBookingRepository } = await import("./repository.js");

    const limitMock = vi.fn().mockResolvedValue([]);
    const whereMock = vi.fn().mockReturnValue({ limit: limitMock });
    const chain = {
      leftJoin: vi.fn(),
      where: whereMock,
    };
    chain.leftJoin.mockReturnValue(chain);
    const fromMock = vi.fn().mockReturnValue(chain);
    const selectMock = vi.fn().mockReturnValue({ from: fromMock });

    const repo = createBookingRepository({ select: selectMock } as never);
    const found = await repo.getBookingForVendor(asVendorId("vendor-1"), asBookingId("bk-missing"));
    expect(found).toBeNull();
  });
});
