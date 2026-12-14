import { describe, it, expect, vi } from "vitest";
import type { DbExecutor } from "@servyn/db";
import { asOrderId, asPaymentId, asProductId, asUserId } from "@servyn/core";
import { OrderStatusSchema, DeliveryDetailsSchema, BulkEnquiryRequestSchema } from "./schema.js";
import { createCommerceRepository } from "./repository.js";

describe("OrderStatusSchema", () => {
  it("accepts all valid statuses", () => {
    for (const s of [
      "pending",
      "confirmed",
      "processing",
      "shipped",
      "delivered",
      "completed",
      "cancelled",
      "refunded",
    ] as const) {
      expect(OrderStatusSchema.parse(s)).toBe(s);
    }
  });
  it("rejects unknown status", () => {
    expect(() => OrderStatusSchema.parse("dispatched")).toThrow();
  });
});

describe("DeliveryDetailsSchema", () => {
  it("parses a valid delivery address", () => {
    const raw = {
      fullName: "Adeola Johnson",
      addressLine1: "10 Piccadilly",
      city: "Manchester",
      postcode: "M1 1AE",
    };
    const result = DeliveryDetailsSchema.parse(raw);
    expect(result.fullName).toBe("Adeola Johnson");
    expect(result.country).toBe("GB");
  });

  it("rejects when fullName is missing", () => {
    expect(() =>
      DeliveryDetailsSchema.parse({
        addressLine1: "10 Piccadilly",
        city: "Manchester",
        postcode: "M1 1AE",
      }),
    ).toThrow();
  });
});

describe("BulkEnquiryRequestSchema", () => {
  it("parses a valid request", () => {
    const result = BulkEnquiryRequestSchema.parse({ quantity: 100, notes: "Urgent" });
    expect(result.quantity).toBe(100);
  });
  it("rejects quantity 0", () => {
    expect(() => BulkEnquiryRequestSchema.parse({ quantity: 0 })).toThrow();
  });
});

describe("createCommerceRepository product review helpers (U27)", () => {
  it("findDeliveredOrderCountByProductId parses count and defaults to 0 when empty", async () => {
    const mockExecutor = {
      select: () => ({
        from: () => ({
          innerJoin: () => ({
            where: vi.fn().mockResolvedValue([{ count: "7" }]),
          }),
        }),
      }),
    } as unknown as DbExecutor;

    const repo = createCommerceRepository(mockExecutor);
    expect(await repo.findDeliveredOrderCountByProductId(asProductId("prod_1"))).toBe(7);

    const emptyExecutor = {
      select: () => ({
        from: () => ({
          innerJoin: () => ({
            where: vi.fn().mockResolvedValue([]),
          }),
        }),
      }),
    } as unknown as DbExecutor;

    expect(
      await createCommerceRepository(emptyExecutor).findDeliveredOrderCountByProductId(
        asProductId("prod_1"),
      ),
    ).toBe(0);
  });

  it("findDeliveredOrderIdsByCustomerAndProduct maps returned order IDs", async () => {
    const mockExecutor = {
      selectDistinct: () => ({
        from: () => ({
          innerJoin: () => ({
            where: () => ({
              orderBy: vi
                .fn()
                .mockResolvedValue([{ id: "ord_1" }, { id: "ord_2" }]),
            }),
          }),
        }),
      }),
    } as unknown as DbExecutor;

    const repo = createCommerceRepository(mockExecutor);
    const ids = await repo.findDeliveredOrderIdsByCustomerAndProduct(
      asUserId("user_1"),
      asProductId("prod_1"),
    );
    expect(ids).toEqual(["ord_1", "ord_2"]);
  });
});

describe("createCommerceRepository attachPaymentToOrder (U28)", () => {
  it("updates paymentId on the target order row", async () => {
    const whereMock = vi.fn().mockResolvedValue(undefined);
    const setMock = vi.fn((arg: { paymentId: string; updatedAt: Date }) => {
      void arg;
      return { where: whereMock };
    });
    const updateMock = vi.fn(() => ({ set: setMock }));
    const mockExecutor = { update: updateMock } as unknown as DbExecutor;

    const repo = createCommerceRepository(mockExecutor);
    await repo.attachPaymentToOrder(asOrderId("ord_1"), asPaymentId("pay_1"));

    expect(updateMock).toHaveBeenCalledTimes(1);
    expect(setMock).toHaveBeenCalledTimes(1);
    const callArg = setMock.mock.calls[0]?.[0];
    expect(callArg?.paymentId).toBe("pay_1");
    expect(callArg?.updatedAt).toBeInstanceOf(Date);
    expect(whereMock).toHaveBeenCalledTimes(1);
  });
});
