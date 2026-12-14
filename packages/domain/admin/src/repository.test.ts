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
