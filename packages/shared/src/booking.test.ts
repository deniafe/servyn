import { describe, it, expect } from "vitest";
import {
  BookingActionSchema,
  CreateBookingSchema,
  EventDetailsDtoSchema,
  QuoteBuildSchema,
  QuoteCreateSchema,
} from "./booking.js";

describe("shared booking Zod schemas", () => {
  it("parses valid CreateBookingSchema", () => {
    const parsed = CreateBookingSchema.parse({
      serviceId: "svc_123",
      scheduledAt: "2027-06-15T10:00:00.000Z",
      selectedAddOns: [{ id: "addon_1", quantity: 2 }],
      eventDetails: {
        address: { line1: "10 Oxford Rd", city: "Manchester", postcode: "M1 5QA" },
        deliveryOption: "delivery",
      },
    });
    expect(parsed.selectedAddOns).toHaveLength(1);
  });

  it("rejects non-UTC scheduledAt in CreateBookingSchema", () => {
    expect(() =>
      CreateBookingSchema.parse({
        serviceId: "svc_123",
        scheduledAt: "2027-06-15 10:00:00",
      }),
    ).toThrow();
  });

  it("parses BookingActionSchema variants and rejects unknown actions", () => {
    expect(BookingActionSchema.parse({ action: "vendor_accept" }).action).toBe("vendor_accept");
    expect(
      BookingActionSchema.parse({
        action: "reschedule_propose",
        proposedAt: "2027-06-16T11:00:00Z",
      }).action,
    ).toBe("reschedule_propose");
    expect(() => BookingActionSchema.parse({ action: "invalid_action" })).toThrow();
  });

  it("parses the open_dispute action and rejects bad payloads (U15)", () => {
    const parsed = BookingActionSchema.parse({
      action: "open_dispute",
      reason: "quality_issue",
      description: "The braids came loose within two days.",
    });
    expect(parsed.action).toBe("open_dispute");
    if (parsed.action === "open_dispute") {
      expect(parsed.reason).toBe("quality_issue");
      expect(parsed.description.length).toBeGreaterThan(0);
    }
    // Invalid reason enum
    expect(() =>
      BookingActionSchema.parse({
        action: "open_dispute",
        reason: "made_up_reason",
        description: "x",
      }),
    ).toThrow();
    // Empty description rejected
    expect(() =>
      BookingActionSchema.parse({
        action: "open_dispute",
        reason: "other",
        description: "",
      }),
    ).toThrow();
  });

  it("validates UK postcode format in EventDetailsDtoSchema", () => {
    expect(() =>
      EventDetailsDtoSchema.parse({
        address: { line1: "10 Road", city: "Manchester", postcode: "!!!" },
      }),
    ).toThrow();
  });

  it("parses QuoteCreateSchema and rejects short descriptions", () => {
    expect(
      QuoteCreateSchema.parse({
        vendorSlug: "mama-t-catering",
        request: { description: "Jollof rice catering for 30 guests", budgetPounds: 400 },
      }).vendorSlug,
    ).toBe("mama-t-catering");

    expect(() =>
      QuoteCreateSchema.parse({
        vendorSlug: "mama-t-catering",
        request: { description: "short" },
      }),
    ).toThrow();
  });

  it("parses QuoteBuildSchema build and decline variants", () => {
    const built = QuoteBuildSchema.parse({
      kind: "build",
      lines: [{ description: "Buffet", amountPounds: 300 }],
    });
    expect(built.kind).toBe("build");
    expect(() => QuoteBuildSchema.parse({ kind: "build", lines: [] })).toThrow();
    expect(QuoteBuildSchema.parse({ kind: "decline", reason: "Fully booked" }).kind).toBe(
      "decline",
    );
  });
});
