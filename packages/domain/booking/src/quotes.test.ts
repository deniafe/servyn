import { describe, it, expect } from "vitest";
import type { DbExecutor } from "@servyn/db";
import { asBookingId, asQuoteId, asUserId, asVendorId } from "@servyn/core";
import { acceptQuote, buildQuote, createQuoteRequest, customerDeclineQuote, declineQuote } from "./quotes.js";

const CUSTOMER = asUserId("01JUSER00000000000000001");
const VENDOR = asVendorId("01JVENDOR000000000000001");
const OTHER_VENDOR = asVendorId("01JVENDOR000000000000002");
const QUOTE_ID = asQuoteId("01JQUOTE0000000000000001");
const BOOKING_ID = asBookingId("01JBOOKING00000000000001");

function fakeExecutor(selectRows: unknown[] = [], returningRows: unknown[] = []): DbExecutor {
  const chain = (resolve: () => unknown): unknown => {
    const handler: ProxyHandler<object> = {
      get(_t, prop) {
        if (prop === "then") return (res: (v: unknown) => unknown) => res(resolve());
        return () => new Proxy({}, handler);
      },
    };
    return new Proxy({}, handler);
  };
  return {
    select: () => chain(() => selectRows),
    insert: () => chain(() => returningRows),
    update: () => chain(() => returningRows),
    delete: () => chain(() => returningRows),
  } as unknown as DbExecutor;
}

function makeQuoteRow(overrides: Partial<Record<string, unknown>> = {}) {
  const now = new Date("2027-01-01T00:00:00.000Z");
  return {
    id: QUOTE_ID,
    customerId: CUSTOMER,
    vendorId: VENDOR,
    bookingId: null,
    state: "requested",
    request: { description: "Catering for 40 guests in Hulme" },
    quoteLines: null,
    totalMinor: null,
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

describe("quotes lifecycle", () => {
  it("createQuoteRequest inserts in requested state", async () => {
    const row = makeQuoteRow();
    const q = await createQuoteRequest(fakeExecutor([], [row]), {
      customerId: CUSTOMER,
      vendorId: VENDOR,
      request: { description: "Catering for 40 guests in Hulme" },
    });
    expect(q.state).toBe("requested");
  });

  it("buildQuote computes totalMinor server-side and moves to quoted", async () => {
    const existing = makeQuoteRow({ state: "requested" });
    const updated = makeQuoteRow({
      state: "quoted",
      quoteLines: [
        { description: "Main course", amountMinor: 25000 },
        { description: "Setup", amountMinor: 5000 },
      ],
      totalMinor: 30000,
    });
    const q = await buildQuote(fakeExecutor([existing], [updated]), {
      quoteId: QUOTE_ID,
      vendorId: VENDOR,
      lines: [
        { description: "Main course", amountMinor: 25000 },
        { description: "Setup", amountMinor: 5000 },
      ],
    });
    expect(q.state).toBe("quoted");
    expect(q.total?.amountMinor).toBe(30000);
  });

  it("buildQuote rejects non-owning vendor", async () => {
    await expect(
      buildQuote(fakeExecutor([makeQuoteRow()]), {
        quoteId: QUOTE_ID,
        vendorId: OTHER_VENDOR,
        lines: [{ description: "Item", amountMinor: 1000 }],
      }),
    ).rejects.toThrow("another vendor");
  });

  it("declineQuote transitions requested → declined", async () => {
    const q = await declineQuote(
      fakeExecutor([makeQuoteRow({ state: "requested" })], [makeQuoteRow({ state: "declined" })]),
      { quoteId: QUOTE_ID, vendorId: VENDOR, reason: "Unavailable" },
    );
    expect(q.state).toBe("declined");
  });

  it("acceptQuote rejects quotes not in quoted state (e.g. already accepted)", async () => {
    await expect(
      acceptQuote(fakeExecutor([makeQuoteRow({ state: "accepted", totalMinor: 10000 })]), {
        quoteId: QUOTE_ID,
        customerId: CUSTOMER,
        bookingId: BOOKING_ID,
      }),
    ).rejects.toThrow("Only a built quote can be accepted");
  });

  it("acceptQuote marks quoted → accepted and links bookingId", async () => {
    const q = await acceptQuote(
      fakeExecutor(
        [makeQuoteRow({ state: "quoted", totalMinor: 15000 })],
        [makeQuoteRow({ state: "accepted", totalMinor: 15000, bookingId: BOOKING_ID })],
      ),
      { quoteId: QUOTE_ID, customerId: CUSTOMER, bookingId: BOOKING_ID },
    );
    expect(q.state).toBe("accepted");
    expect(q.bookingId).toBe(BOOKING_ID);
  });

  it("customerDeclineQuote transitions quoted → declined", async () => {
    const q = await customerDeclineQuote(
      fakeExecutor(
        [makeQuoteRow({ state: "quoted", totalMinor: 15000 })],
        [makeQuoteRow({ state: "declined", totalMinor: 15000 })],
      ),
      { quoteId: QUOTE_ID, customerId: CUSTOMER },
    );
    expect(q.state).toBe("declined");
  });
});
