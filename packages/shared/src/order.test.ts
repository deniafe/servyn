import { describe, it, expect } from "vitest";
import {
  AddressSchema,
  CartItemSnapshotSchema,
  CreateOrderInputSchema,
  SendQuoteInputSchema,
  BulkEnquiryDtoSchema,
  OrderDtoSchema,
  DeliveryMethodSchema,
  MarkShippedInputSchema,
  RequestReturnInputSchema,
  ReportOrderInputSchema,
  OrderCancelInputSchema,
  MessageDtoSchema,
  SendMessageInputSchema,
  DeclineReturnInputSchema,
  maskPartyDisplayName,
} from "./order";

describe("AddressSchema", () => {
  it("upcases postcode", () => {
    const result = AddressSchema.parse({
      fullName: "Jane Smith",
      line1: "10 Test St",
      city: "Manchester",
      postcode: "m1 1aa",
      country: "GB",
    });
    expect(result.postcode).toBe("M1 1AA");
  });

  it("rejects too-short postcode", () => {
    expect(() =>
      AddressSchema.parse({
        fullName: "Jane",
        line1: "10 Test",
        city: "Manchester",
        postcode: "M1",
        country: "GB",
      }),
    ).toThrow();
  });

  it("accepts optional fields", () => {
    const result = AddressSchema.parse({
      fullName: "Jane",
      line1: "10 Test St",
      line2: "Flat 2",
      city: "Manchester",
      postcode: "M1 1AA",
      country: "GB",
      phone: "07700000000",
    });
    expect(result.line2).toBe("Flat 2");
  });
});

describe("DeliveryMethodSchema", () => {
  it("accepts standard and express", () => {
    expect(DeliveryMethodSchema.parse("standard")).toBe("standard");
    expect(DeliveryMethodSchema.parse("express")).toBe("express");
  });

  it("rejects unknown method", () => {
    expect(() => DeliveryMethodSchema.parse("overnight")).toThrow();
  });
});

describe("CartItemSnapshotSchema", () => {
  it("parses minimal snapshot", () => {
    const result = CartItemSnapshotSchema.parse({ title: "Shea Butter" });
    expect(result.title).toBe("Shea Butter");
    expect(result.image).toBeUndefined();
  });
});

describe("CreateOrderInputSchema", () => {
  it("parses valid input without guest items", () => {
    const result = CreateOrderInputSchema.parse({
      addressId: "addr_01",
      deliveryMethod: "standard",
    });
    expect(result.guestItems).toBeUndefined();
  });

  it("parses with guest items", () => {
    const result = CreateOrderInputSchema.parse({
      addressId: "addr_01",
      deliveryMethod: "express",
      guestItems: [{ productId: "prod_01", qty: 2, isBulk: false }],
    });
    expect(result.guestItems).toHaveLength(1);
  });

  it("rejects missing addressId", () => {
    expect(() =>
      CreateOrderInputSchema.parse({ deliveryMethod: "standard" }),
    ).toThrow();
  });
});

describe("SendQuoteInputSchema", () => {
  it("accepts valid quote lines", () => {
    const result = SendQuoteInputSchema.parse({
      lines: [{ description: "Shea Butter x50", unitPriceMinor: 1200, quantity: 50 }],
    });
    expect(result.lines).toHaveLength(1);
  });

  it("rejects empty lines array", () => {
    expect(() => SendQuoteInputSchema.parse({ lines: [] })).toThrow();
  });

  it("rejects negative unit price", () => {
    expect(() =>
      SendQuoteInputSchema.parse({
        lines: [{ description: "Item", unitPriceMinor: -100, quantity: 1 }],
      }),
    ).toThrow();
  });
});

describe("BulkEnquiryDtoSchema", () => {
  const base = {
    id: "enq_01",
    productId: "prod_01",
    productTitle: "Shea Butter",
    productSlug: "shea-butter",
    customerId: "user_01",
    sellerId: "user_02",
    state: "enquired" as const,
    request: { quantity: 50 },
    quoteLines: null,
    quoteTotalMinor: null,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  it("parses enquired state", () => {
    expect(BulkEnquiryDtoSchema.parse(base).state).toBe("enquired");
  });

  it("parses quoted state with lines", () => {
    const result = BulkEnquiryDtoSchema.parse({
      ...base,
      state: "quoted",
      quoteLines: [{ description: "50 units", unitPriceMinor: 1200, quantity: 50 }],
      quoteTotalMinor: 60000,
    });
    expect(result.quoteLines).toHaveLength(1);
    expect(result.quoteTotalMinor).toBe(60000);
  });
});

describe("OrderDtoSchema", () => {
  it("parses a minimal order", () => {
    const result = OrderDtoSchema.parse({
      id: "ord_01",
      customerId: "user_01",
      sellerId: "user_02",
      status: "confirmed",
      totalMinor: 2500,
      deliveryMinor: 399,
      deliveryMethod: "standard",
      delivery: {
        fullName: "Jane Smith",
        addressLine1: "10 Test St",
        city: "Manchester",
        postcode: "M1 1AA",
        country: "GB",
      },
      items: [],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });
    expect(result.status).toBe("confirmed");
  });

  it("parses order with tracking fields (U26)", () => {
    const result = OrderDtoSchema.parse({
      id: "ord_02",
      customerId: "user_01",
      sellerId: "user_02",
      status: "shipped",
      totalMinor: 3000,
      deliveryMinor: 399,
      deliveryMethod: "standard",
      delivery: {
        fullName: "Jane Smith",
        addressLine1: "10 Test St",
        city: "Manchester",
        postcode: "M1 1AA",
        country: "GB",
      },
      items: [],
      trackingCarrier: "Royal Mail",
      trackingNumber: "JD123456789GB",
      statusHistory: [{ status: "placed", at: new Date().toISOString() }],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });
    expect(result.trackingCarrier).toBe("Royal Mail");
    expect(result.trackingNumber).toBe("JD123456789GB");
    expect(result.statusHistory).toHaveLength(1);
  });

  it("parses order with return request (U26)", () => {
    const result = OrderDtoSchema.parse({
      id: "ord_03",
      customerId: "user_01",
      sellerId: "user_02",
      status: "delivered",
      totalMinor: 3000,
      deliveryMinor: 399,
      deliveryMethod: "standard",
      delivery: {
        fullName: "Jane Smith",
        addressLine1: "10 Test St",
        city: "Manchester",
        postcode: "M1 1AA",
        country: "GB",
      },
      items: [],
      returnRequestedAt: new Date().toISOString(),
      returnReason: "Item arrived damaged.",
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });
    expect(result.returnReason).toBe("Item arrived damaged.");
  });
});

describe("MarkShippedInputSchema (U26)", () => {
  it("parses valid input", () => {
    const result = MarkShippedInputSchema.parse({ carrier: "Royal Mail", trackingNumber: "JD123" });
    expect(result.carrier).toBe("Royal Mail");
  });

  it("rejects empty carrier", () => {
    expect(() => MarkShippedInputSchema.parse({ carrier: "", trackingNumber: "JD123" })).toThrow();
  });
});

describe("RequestReturnInputSchema (U26)", () => {
  it("parses valid reason", () => {
    const result = RequestReturnInputSchema.parse({ reason: "Item is damaged and not as described." });
    expect(result.reason).toContain("damaged");
  });

  it("rejects too-short reason", () => {
    expect(() => RequestReturnInputSchema.parse({ reason: "Bad" })).toThrow();
  });
});

describe("ReportOrderInputSchema (U26)", () => {
  it("parses valid description", () => {
    const result = ReportOrderInputSchema.parse({ description: "Order never arrived after 3 weeks." });
    expect(result.description.length).toBeGreaterThan(10);
  });
});

describe("OrderCancelInputSchema (U26)", () => {
  it("parses without reason", () => {
    const result = OrderCancelInputSchema.parse({});
    expect(result.reason).toBeUndefined();
  });

  it("parses with reason", () => {
    const result = OrderCancelInputSchema.parse({ reason: "Changed my mind." });
    expect(result.reason).toBe("Changed my mind.");
  });
});

describe("SendMessageInputSchema (U26)", () => {
  it("accepts non-empty body", () => {
    const result = SendMessageInputSchema.parse({ body: "Hello, is this still available?" });
    expect(result.body).toContain("Hello");
  });

  it("rejects empty body", () => {
    expect(() => SendMessageInputSchema.parse({ body: "   " })).toThrow();
  });
});

describe("MessageDtoSchema (U26)", () => {
  it("parses a message", () => {
    const result = MessageDtoSchema.parse({
      id: "msg_01",
      conversationId: "conv_01",
      senderId: "user_01",
      senderName: "Amara T.",
      body: "Hello!",
      redacted: false,
      createdAt: new Date().toISOString(),
    });
    expect(result.senderName).toBe("Amara T.");
    expect(result.redacted).toBe(false);
  });

  it("parses a redacted message", () => {
    const result = MessageDtoSchema.parse({
      id: "msg_02",
      conversationId: "conv_01",
      senderId: "user_02",
      senderName: "You",
      body: null,
      redacted: true,
      createdAt: new Date().toISOString(),
    });
    expect(result.redacted).toBe(true);
    expect(result.body).toBeNull();
  });
});

describe("MarkShippedInputSchema trim & DeclineReturnInputSchema (U26)", () => {
  it("rejects whitespace-only tracking number", () => {
    expect(() =>
      MarkShippedInputSchema.parse({ carrier: "Royal Mail", trackingNumber: "   " }),
    ).toThrow();
  });

  it("validates DeclineReturnInputSchema", () => {
    expect(() => DeclineReturnInputSchema.parse({ declineReason: "short" })).toThrow();
    const res = DeclineReturnInputSchema.parse({ declineReason: "Item was custom-made to order." });
    expect(res.declineReason).toBe("Item was custom-made to order.");
  });
});

describe("maskPartyDisplayName (U26)", () => {
  it("masks last name to initial and never leaks emails", () => {
    expect(maskPartyDisplayName("Amara Taylor")).toBe("Amara T.");
    expect(maskPartyDisplayName("Amara")).toBe("Amara");
    expect(maskPartyDisplayName("amara@example.com", "Customer")).toBe("Customer");
    expect(maskPartyDisplayName(null, "User")).toBe("User");
  });
});

// ── U28: OrderDtoSchema paymentState field ────────────────────────────────────

function makeMinimalOrderDto(overrides: Record<string, unknown> = {}) {
  return {
    id: "ord_01",
    customerId: "user_01",
    sellerId: "user_02",
    status: "confirmed",
    totalMinor: 2500,
    deliveryMinor: 395,
    deliveryMethod: "standard",
    delivery: {
      fullName: "Jane Smith",
      addressLine1: "10 Test St",
      city: "Manchester",
      postcode: "M1 1AA",
      country: "GB",
    },
    items: [],
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    ...overrides,
  };
}

describe("OrderDtoSchema paymentState (U28)", () => {
  it("accepts paymentState: 'held'", () => {
    const result = OrderDtoSchema.parse(makeMinimalOrderDto({ paymentState: "held" }));
    expect(result.paymentState).toBe("held");
  });

  it("accepts paymentState: null (pre-U28 orders)", () => {
    const result = OrderDtoSchema.parse(makeMinimalOrderDto({ paymentState: null }));
    expect(result.paymentState).toBeNull();
  });

  it("accepts missing paymentState (backward-compatible)", () => {
    const result = OrderDtoSchema.parse(makeMinimalOrderDto());
    expect(result.paymentState).toBeUndefined();
  });

  it("accepts all valid payment states", () => {
    const states = [
      "requires_payment",
      "processing",
      "held",
      "releasable",
      "released",
      "refund_pending",
      "refunded",
      "error",
    ] as const;
    for (const state of states) {
      const result = OrderDtoSchema.parse(makeMinimalOrderDto({ paymentState: state }));
      expect(result.paymentState).toBe(state);
    }
  });

  it("accepts paymentId: null and paymentId: string", () => {
    const withId = OrderDtoSchema.parse(
      makeMinimalOrderDto({ paymentId: "pay_01", paymentState: "held" }),
    );
    expect(withId.paymentId).toBe("pay_01");

    const withNull = OrderDtoSchema.parse(makeMinimalOrderDto({ paymentId: null }));
    expect(withNull.paymentId).toBeNull();
  });
});
