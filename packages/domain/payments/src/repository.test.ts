import { describe, it, expect, vi } from "vitest";
import { asVendorId } from "@servyn/core";
import type { DbExecutor } from "@servyn/db";
import { createPaymentsRepository } from "./repository.js";

vi.mock("server-only", () => ({}));
import {
  PaymentStateSchema,
  ReleaseBasisSchema,
  RefundReasonSchema,
  FeeWaiverKindSchema,
} from "./schema.js";

describe("PaymentStateSchema", () => {
  const validStates = [
    "requires_payment",
    "processing",
    "held",
    "releasable",
    "released",
    "refund_pending",
    "refunded",
    "disputed",
    "under_review",
    "error",
  ] as const;

  it.each(validStates)("accepts state %s", (state) => {
    expect(PaymentStateSchema.parse(state)).toBe(state);
  });

  it("rejects unknown state", () => {
    expect(() => PaymentStateSchema.parse("paid")).toThrow();
  });
});

describe("ReleaseBasisSchema", () => {
  it("accepts completion_confirm", () => {
    expect(ReleaseBasisSchema.parse("completion_confirm")).toBe("completion_confirm");
  });

  it("accepts auto_48h", () => {
    expect(ReleaseBasisSchema.parse("auto_48h")).toBe("auto_48h");
  });

  it("rejects unknown basis", () => {
    expect(() => ReleaseBasisSchema.parse("manual")).toThrow();
  });
});

describe("RefundReasonSchema", () => {
  it("accepts all valid reasons", () => {
    for (const r of ["vendor_cancel", "customer_cancel", "dispute_resolved", "admin"] as const) {
      expect(RefundReasonSchema.parse(r)).toBe(r);
    }
  });
});

describe("FeeWaiverKindSchema", () => {
  it("accepts early_adopter and promo", () => {
    expect(FeeWaiverKindSchema.parse("early_adopter")).toBe("early_adopter");
    expect(FeeWaiverKindSchema.parse("promo")).toBe("promo");
  });
});

describe("createPaymentsRepository vendor statements & export methods", () => {
  it("computes UTC calendar-month statement bounds without timezone shift", async () => {
    const limitMock = vi.fn().mockResolvedValue([
      {
        month: "2026-12",
        releasedMinor: 54000,
        platformFeesMinor: 6000,
        bookingCount: 5,
      },
    ]);
    const orderByMock = vi.fn().mockReturnValue({ limit: limitMock });
    const groupByMock = vi.fn().mockReturnValue({ orderBy: orderByMock });
    const whereMock = vi.fn().mockReturnValue({ groupBy: groupByMock });
    const innerJoinMock = vi.fn().mockReturnValue({ where: whereMock });
    const fromMock = vi.fn().mockReturnValue({ innerJoin: innerJoinMock });
    const selectMock = vi.fn().mockReturnValue({ from: fromMock });
    const fakeDb = { select: selectMock } as unknown as DbExecutor;

    const repo = createPaymentsRepository(fakeDb);
    const statements = await repo.getVendorStatements(asVendorId("vendor-1"));

    expect(statements).toHaveLength(1);
    expect(statements[0]).toEqual({
      periodLabel: "December 2026",
      periodFrom: "2026-12-01",
      periodTo: "2026-12-31",
      releasedMinor: 54000,
      platformFeesMinor: 6000,
      netVendorMinor: 54000,
      bookingCount: 5,
    });
  });

  it("maps transaction export rows", async () => {
    const now = new Date("2026-12-12T10:00:00.000Z");
    const orderByMock = vi.fn().mockResolvedValue([
      {
        id: "pay-1",
        bookingId: "bk-1",
        serviceTitle: "Box Braids",
        amountMinor: 10000,
        vendorShareMinor: 9000,
        platformFeeMinor: 1000,
        state: "released",
        heldAt: now,
        releasedAt: now,
        releaseBasis: "completion_confirm",
      },
    ]);
    const whereMock = vi.fn().mockReturnValue({ orderBy: orderByMock });
    const leftJoinMock = vi.fn().mockReturnValue({ where: whereMock });
    const innerJoinMock = vi.fn().mockReturnValue({ leftJoin: leftJoinMock });
    const fromMock = vi.fn().mockReturnValue({ innerJoin: innerJoinMock });
    const selectMock = vi.fn().mockReturnValue({ from: fromMock });
    const fakeDb = { select: selectMock } as unknown as DbExecutor;

    const repo = createPaymentsRepository(fakeDb);
    const rows = await repo.getVendorTransactionsForExport(asVendorId("vendor-1"), now, now);

    expect(rows).toHaveLength(1);
    expect(rows[0]?.paymentId).toBe("pay-1");
    expect(rows[0]?.serviceTitle).toBe("Box Braids");
  });
});
