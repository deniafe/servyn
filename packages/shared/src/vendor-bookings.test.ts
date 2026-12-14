import { describe, expect, it } from "vitest";
import {
  ExportJobDtoSchema,
  VendorBookingItemDtoSchema,
  VendorStatementDtoSchema,
} from "./index";

describe("VendorBookingItemDtoSchema", () => {
  it("parses a valid vendor booking item", () => {
    const parsed = VendorBookingItemDtoSchema.parse({
      id: "01JABCDEF0123456789ABCDEFG",
      status: "confirmed",
      serviceTitle: "Knotless Braids",
      customerName: "Sarah M.",
      scheduledAtIso: "2026-12-15T10:00:00.000Z",
      durationMinutes: 180,
      grossMinor: 12000,
      platformFeeMinor: 1200,
      vendorShareMinor: 10800,
      paymentState: "held",
      autoReleaseAtIso: "2026-12-17T10:00:00.000Z",
      notes: "Sensitive scalp",
      conversationId: "conv-1",
      hasChildcareDetails: false,
      disputeId: null,
    });
    expect(parsed.customerName).toBe("Sarah M.");
    expect(parsed.vendorShareMinor).toBe(10800);
  });

  it("rejects non-integer money fields", () => {
    expect(() =>
      VendorBookingItemDtoSchema.parse({
        id: "01JABCDEF0123456789ABCDEFG",
        status: "confirmed",
        serviceTitle: "Knotless Braids",
        customerName: "Sarah M.",
        scheduledAtIso: "2026-12-15T10:00:00.000Z",
        durationMinutes: 180,
        grossMinor: 120.5,
        platformFeeMinor: 1200,
        vendorShareMinor: 10800,
        paymentState: null,
        autoReleaseAtIso: null,
        notes: null,
        conversationId: null,
        hasChildcareDetails: false,
        disputeId: null,
      }),
    ).toThrow();
  });
});

describe("VendorStatementDtoSchema", () => {
  it("parses a valid monthly statement", () => {
    const parsed = VendorStatementDtoSchema.parse({
      periodLabel: "December 2026",
      periodFrom: "2026-12-01",
      periodTo: "2026-12-31",
      releasedMinor: 54000,
      platformFeesMinor: 6000,
      netVendorMinor: 54000,
      bookingCount: 5,
    });
    expect(parsed.periodLabel).toBe("December 2026");
    expect(parsed.bookingCount).toBe(5);
  });
});

describe("ExportJobDtoSchema", () => {
  it("parses a valid export job", () => {
    const parsed = ExportJobDtoSchema.parse({
      id: "01JABCDEF0123456789ABCDEFH",
      kind: "tax_summary",
      format: "pdf",
      state: "completed",
      rangeFrom: "2026-12-01T00:00:00.000Z",
      rangeTo: "2026-12-31T23:59:59.999Z",
      createdAt: "2026-12-12T10:00:00.000Z",
    });
    expect(parsed.kind).toBe("tax_summary");
    expect(parsed.state).toBe("completed");
  });

  it("rejects invalid format or state", () => {
    expect(() =>
      ExportJobDtoSchema.parse({
        id: "01JABCDEF0123456789ABCDEFH",
        kind: "transactions",
        format: "xlsx",
        state: "completed",
        rangeFrom: "2026-12-01T00:00:00.000Z",
        rangeTo: "2026-12-31T23:59:59.999Z",
        createdAt: "2026-12-12T10:00:00.000Z",
      }),
    ).toThrow();
  });
});
