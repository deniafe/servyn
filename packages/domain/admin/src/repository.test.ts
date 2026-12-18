import { describe, it, expect, vi } from "vitest";
import { asUserId } from "@servyn/core";
import type { DbExecutor } from "@servyn/db";
import { createAdminRepository } from "./repository";

vi.mock("server-only", () => ({}));
import {
  SupportTicketStateSchema,
  SupportQueueSchema,
  ExportJobKindSchema,
  ExportFormatSchema,
  AuditLogMetadataSchema,
} from "./schema";

describe("SupportTicketStateSchema", () => {
  it("accepts all valid states", () => {
    for (const s of ["open", "in_progress", "resolved", "closed"] as const) {
      expect(SupportTicketStateSchema.parse(s)).toBe(s);
    }
  });
});

describe("SupportQueueSchema", () => {
  it("accepts all valid queues", () => {
    for (const q of ["general", "payments", "disputes", "safety", "technical"] as const) {
      expect(SupportQueueSchema.parse(q)).toBe(q);
    }
  });
});

describe("ExportJobKindSchema", () => {
  it("accepts transactions, bookings, tax_summary", () => {
    expect(ExportJobKindSchema.parse("transactions")).toBe("transactions");
    expect(ExportJobKindSchema.parse("tax_summary")).toBe("tax_summary");
  });
});

describe("ExportFormatSchema", () => {
  it("accepts csv and pdf", () => {
    expect(ExportFormatSchema.parse("csv")).toBe("csv");
    expect(ExportFormatSchema.parse("pdf")).toBe("pdf");
  });
  it("rejects xlsx", () => {
    expect(() => ExportFormatSchema.parse("xlsx")).toThrow();
  });
});

describe("AuditLogMetadataSchema", () => {
  it("accepts any string-keyed object", () => {
    const result = AuditLogMetadataSchema.parse({ bookingId: "bk-1", reason: "admin" });
    expect(result["bookingId"]).toBe("bk-1");
  });

  it("parses an empty object", () => {
    expect(AuditLogMetadataSchema.parse({})).toEqual({});
  });
});

describe("createAdminRepository.findExportJobsByVendorId", () => {
  it("maps returned export job rows for the vendor", async () => {
    const now = new Date("2026-12-12T10:00:00.000Z");
    const limitMock = vi.fn().mockResolvedValue([
      {
        id: "01JABCDEF0123456789ABCDEFG",
        vendorId: "user-1",
        kind: "transactions",
        format: "csv",
        state: "completed",
        rangeFrom: now,
        rangeTo: now,
        objectKey: "exports/user-1/01JABCDEF0123456789ABCDEFG.csv",
        createdAt: now,
        updatedAt: now,
      },
    ]);
    const orderByMock = vi.fn().mockReturnValue({ limit: limitMock });
    const whereMock = vi.fn().mockReturnValue({ orderBy: orderByMock });
    const fromMock = vi.fn().mockReturnValue({ where: whereMock });
    const selectMock = vi.fn().mockReturnValue({ from: fromMock });
    const fakeDb = { select: selectMock } as unknown as DbExecutor;

    const repo = createAdminRepository(fakeDb);
    const jobs = await repo.findExportJobsByVendorId(asUserId("user-1"));

    expect(jobs).toHaveLength(1);
    expect(jobs[0]?.kind).toBe("transactions");
    expect(jobs[0]?.state).toBe("completed");
    expect(limitMock).toHaveBeenCalledWith(50);
  });
});

describe("createAdminRepository reconciliation queries", () => {
  it("findStuckPaymentsForReconciliation maps rows including hasTransfer", async () => {
    const now = new Date("2026-12-13T09:00:00.000Z");
    const limitMock = vi.fn().mockResolvedValue([
      {
        id: "pay-1",
        bookingId: null,
        orderId: "ord-1",
        amountMinor: 4500,
        state: "processing",
        autoReleaseAt: null,
        createdAt: now,
        stripePaymentIntentId: "pi_123",
        vendorName: "Lagos Spice Market",
        hasTransfer: false,
      },
    ]);
    const orderByMock = vi.fn().mockReturnValue({ limit: limitMock });
    const whereMock = vi.fn().mockReturnValue({ orderBy: orderByMock });
    const fromMock = vi.fn().mockReturnValue({ where: whereMock });
    const selectMock = vi.fn().mockReturnValue({ from: fromMock });
    const fakeDb = { select: selectMock } as unknown as DbExecutor;

    const repo = createAdminRepository(fakeDb);
    const result = await repo.findStuckPaymentsForReconciliation();

    expect(result).toHaveLength(1);
    expect(result[0]?.vendorName).toBe("Lagos Spice Market");
    expect(result[0]?.hasTransfer).toBe(false);
    expect(limitMock).toHaveBeenCalledWith(200);
  });

  it("findFailedWebhookEventsForReconciliation maps webhook rows", async () => {
    const now = new Date("2026-12-13T11:30:00.000Z");
    const limitMock = vi.fn().mockResolvedValue([
      {
        id: "wh-1",
        provider: "stripe",
        eventId: "evt_123",
        type: "payment_intent.succeeded",
        payload: {},
        state: "failed",
        processedAt: null,
        createdAt: now,
      },
    ]);
    const orderByMock = vi.fn().mockReturnValue({ limit: limitMock });
    const whereMock = vi.fn().mockReturnValue({ orderBy: orderByMock });
    const fromMock = vi.fn().mockReturnValue({ where: whereMock });
    const selectMock = vi.fn().mockReturnValue({ from: fromMock });
    const fakeDb = { select: selectMock } as unknown as DbExecutor;

    const repo = createAdminRepository(fakeDb);
    const events = await repo.findFailedWebhookEventsForReconciliation(60, "stripe");

    expect(events).toHaveLength(1);
    expect(events[0]?.eventId).toBe("evt_123");
    expect(events[0]?.state).toBe("failed");
    expect(limitMock).toHaveBeenCalledWith(500);
  });

  it("findRecentTransfersForReconciliation maps transfer rows", async () => {
    const now = new Date("2026-12-13T10:00:00.000Z");
    const limitMock = vi.fn().mockResolvedValue([
      {
        id: "tr-1",
        paymentId: "pay-1",
        stripeTransferId: "tr_stripe_1",
        amountMinor: 3200,
        createdAt: now,
      },
    ]);
    const orderByMock = vi.fn().mockReturnValue({ limit: limitMock });
    const whereMock = vi.fn().mockReturnValue({ orderBy: orderByMock });
    const fromMock = vi.fn().mockReturnValue({ where: whereMock });
    const selectMock = vi.fn().mockReturnValue({ from: fromMock });
    const fakeDb = { select: selectMock } as unknown as DbExecutor;

    const repo = createAdminRepository(fakeDb);
    const rows = await repo.findRecentTransfersForReconciliation(24);

    expect(rows).toHaveLength(1);
    expect(rows[0]?.stripeTransferId).toBe("tr_stripe_1");
    expect(limitMock).toHaveBeenCalledWith(50);
  });

  it("findBreachedDisputesForReconciliation maps overdue disputes", async () => {
    const openedAt = new Date("2026-12-10T08:00:00.000Z");
    const limitMock = vi.fn().mockResolvedValue([
      {
        id: "disp-1",
        bookingId: "bk-1",
        state: "open",
        openedAt,
      },
    ]);
    const orderByMock = vi.fn().mockReturnValue({ limit: limitMock });
    const whereMock = vi.fn().mockReturnValue({ orderBy: orderByMock });
    const fromMock = vi.fn().mockReturnValue({ where: whereMock });
    const selectMock = vi.fn().mockReturnValue({ from: fromMock });
    const fakeDb = { select: selectMock } as unknown as DbExecutor;

    const repo = createAdminRepository(fakeDb);
    const rows = await repo.findBreachedDisputesForReconciliation(48);

    expect(rows).toHaveLength(1);
    expect(rows[0]?.id).toBe("disp-1");
    expect(rows[0]?.state).toBe("open");
    expect(limitMock).toHaveBeenCalledWith(100);
  });
});

function makeSelectChain(resolvedRows: unknown[]) {
  const limitMock = vi.fn().mockResolvedValue(resolvedRows);
  const orderByMock = vi.fn().mockReturnValue({ limit: limitMock });
  const whereMock = vi.fn().mockReturnValue({ orderBy: orderByMock });
  const chain: Record<string, unknown> = {
    where: whereMock,
  };
  chain["innerJoin"] = vi.fn().mockReturnValue(chain);
  return {
    from: vi.fn().mockReturnValue(chain),
  };
}

describe("createAdminRepository live_invoices bridging", () => {
  it("findPaymentsForAdmin merges live_invoices rows, maps paid_held -> held, and sets refId", async () => {
    const t1 = new Date("2026-12-15T10:00:00.000Z");
    const t2 = new Date("2026-12-15T12:00:00.000Z");
    const selectMock = vi
      .fn()
      .mockReturnValueOnce(
        makeSelectChain([
          {
            id: "pay-1",
            bookingId: "bk-1",
            orderId: null,
            amountMinor: 3000,
            state: "held",
            autoReleaseAt: null,
            createdAt: t1,
            stripePaymentIntentId: "pi_canon_1",
            vendorName: "Canonical Vendor",
          },
        ]),
      )
      .mockReturnValueOnce(
        makeSelectChain([
          {
            id: "inv-1",
            refId: "SRV-38QRC7",
            kind: "service",
            totalMinor: 4950,
            status: "paid_held",
            providerName: "yetunde jowosimi bamidele",
            autoReleaseAt: null,
            paidAt: t2,
            createdAt: t1,
            stripeSessionId: "pi_live_1",
          },
        ]),
      );

    const repo = createAdminRepository({ select: selectMock } as unknown as DbExecutor);
    const rows = await repo.findPaymentsForAdmin({ state: "held", limit: 50 });

    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({
      id: "inv-1",
      bookingId: "SRV-38QRC7",
      orderId: null,
      amountMinor: 4950,
      state: "held",
      vendorName: "yetunde jowosimi bamidele",
      stripePaymentIntentId: "pi_live_1",
    });
    expect(rows[1]?.id).toBe("pay-1");
  });

  it("findPaymentsForAdmin skips live_invoices when state has no live_invoices mapping", async () => {
    const selectMock = vi.fn().mockReturnValueOnce(makeSelectChain([]));
    const repo = createAdminRepository({ select: selectMock } as unknown as DbExecutor);

    const rows = await repo.findPaymentsForAdmin({ state: "processing", limit: 50 });

    expect(rows).toEqual([]);
    expect(selectMock).toHaveBeenCalledTimes(1);
  });

  it("findBookingsForAdmin merges kind='service' live_invoices rows and maps paid_held -> confirmed", async () => {
    const paidAt = new Date("2026-12-15T12:00:00.000Z");
    const selectMock = vi
      .fn()
      .mockReturnValueOnce(makeSelectChain([]))
      .mockReturnValueOnce(
        makeSelectChain([
          {
            id: "inv-1",
            refId: "SRV-38QRC7",
            title: "Rental Services",
            providerName: "yetunde jowosimi bamidele",
            customerEmail: "customer@example.com",
            status: "paid_held",
            paidAt,
            createdAt: paidAt,
            totalMinor: 4950,
          },
        ]),
      );

    const repo = createAdminRepository({ select: selectMock } as unknown as DbExecutor);
    const rows = await repo.findBookingsForAdmin({ status: "confirmed", limit: 50 });

    expect(rows).toHaveLength(1);
    expect(rows[0]).toEqual({
      id: "SRV-38QRC7",
      serviceTitle: "Rental Services",
      vendorName: "yetunde jowosimi bamidele",
      customerEmail: "customer@example.com",
      status: "confirmed",
      paymentState: "held",
      bookedAt: paidAt,
      amountMinor: 4950,
    });
  });

  it("findOrdersForAdmin merges kind='product' live_invoices rows and maps released -> delivered", async () => {
    const paidAt = new Date("2026-12-15T13:00:00.000Z");
    const selectMock = vi
      .fn()
      .mockReturnValueOnce(makeSelectChain([]))
      .mockReturnValueOnce(
        makeSelectChain([
          {
            id: "inv-2",
            refId: "SRV-SQ421T",
            providerName: "Palm Seller",
            customerEmail: "buyer@example.com",
            status: "released",
            paidAt,
            createdAt: paidAt,
            totalMinor: 7500,
          },
        ]),
      );

    const repo = createAdminRepository({ select: selectMock } as unknown as DbExecutor);
    const rows = await repo.findOrdersForAdmin({ status: "delivered", limit: 50 });

    expect(rows).toHaveLength(1);
    expect(rows[0]).toEqual({
      id: "SRV-SQ421T",
      sellerName: "Palm Seller",
      customerEmail: "buyer@example.com",
      itemCount: 1,
      totalMinor: 7500,
      status: "delivered",
      paymentState: "released",
      placedAt: paidAt,
    });
  });
});

describe("createAdminRepository admin sync fixes", () => {
  it("flagReportedListing flags a service when matched, or falls back to product", async () => {
    const returningServiceMock = vi.fn().mockResolvedValue([{ id: "svc-1" }]);
    const whereServiceMock = vi.fn().mockReturnValue({ returning: returningServiceMock });
    const setServiceMock = vi.fn().mockReturnValue({ where: whereServiceMock });
    const updateServiceMock = vi.fn().mockReturnValue({ set: setServiceMock });

    const repo1 = createAdminRepository({ update: updateServiceMock } as unknown as DbExecutor);
    expect(await repo1.flagReportedListing("svc-1")).toBe("service");
    expect(updateServiceMock).toHaveBeenCalledTimes(1);

    const returningEmptyMock = vi.fn().mockResolvedValue([]);
    const returningProductMock = vi.fn().mockResolvedValue([{ id: "prod-1" }]);
    const updateProductMock = vi
      .fn()
      .mockReturnValueOnce({
        set: vi.fn().mockReturnValue({
          where: vi.fn().mockReturnValue({ returning: returningEmptyMock }),
        }),
      })
      .mockReturnValueOnce({
        set: vi.fn().mockReturnValue({
          where: vi.fn().mockReturnValue({ returning: returningProductMock }),
        }),
      });

    const repo2 = createAdminRepository({ update: updateProductMock } as unknown as DbExecutor);
    expect(await repo2.flagReportedListing("prod-1")).toBe("product");
    expect(updateProductMock).toHaveBeenCalledTimes(2);
  });

  it("getAdminDashboardChartsData reads saved SLA config and returns queueBacklog", async () => {
    const limitMock = vi.fn().mockResolvedValue([
      {
        metadata: {
          config: [
            { queue: "disputes", targetHours: 12 },
            { queue: "verifications", targetHours: 24 },
          ],
        },
      },
    ]);
    const orderByMock = vi.fn().mockReturnValue({ limit: limitMock });
    const whereMock = vi.fn().mockReturnValue({ orderBy: orderByMock });
    const fromMock = vi.fn().mockReturnValue({ where: whereMock });
    const selectMock = vi.fn().mockReturnValue({ from: fromMock });

    const executeMock = vi
      .fn()
      .mockResolvedValueOnce([]) // trendRes
      .mockResolvedValueOnce([
        {
          disputes_open: 2,
          disputes_breach: 1,
          support_open: 3,
          support_breach: 0,
          verif_open: 5,
          verif_breach: 2,
          safety_open: 1,
          safety_breach: 1,
          reviews_open: 4,
          reviews_breach: 0,
        },
      ]) // queueRes
      .mockResolvedValueOnce([]) // paymentRes
      .mockResolvedValueOnce([{ invited: 10, applied: 8, verified: 6, active: 4 }]); // funnelRes

    const repo = createAdminRepository({
      select: selectMock,
      execute: executeMock,
    } as unknown as DbExecutor);

    const data = await repo.getAdminDashboardChartsData(30);
    expect(selectMock).toHaveBeenCalledTimes(1);
    expect(executeMock).toHaveBeenCalledTimes(4);
    expect(data.queueBacklog.find((q) => q.queue === "Verification")).toEqual({
      queue: "Verification",
      open: 5,
      slaBreached: 2,
      href: "/admin/verification",
    });
    expect(data.queueBacklog.find((q) => q.queue === "Disputes")).toEqual({
      queue: "Disputes",
      open: 2,
      slaBreached: 1,
      href: "/admin/disputes",
    });
  });
});
