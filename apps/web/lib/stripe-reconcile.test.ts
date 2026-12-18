import { beforeEach, describe, expect, it, vi } from "vitest";
import { asBookingId, asOrderId, asPaymentId, asUserId } from "@servyn/core";

const mocks = vi.hoisted(() => ({
  retrievePi: vi.fn(),
  findOrderById: vi.fn(),
  findPaymentByOrderId: vi.fn(),
  updateOrderStatus: vi.fn(),
  clearCartForUser: vi.fn(),
  updatePaymentState: vi.fn(),
  findBookingById: vi.fn(),
  findPaymentByBookingId: vi.fn(),
  attachPaymentToBooking: vi.fn(),
  applyTransition: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@servyn/observability", () => ({
  createLogger: () => ({ info: vi.fn(), warn: vi.fn(), error: vi.fn() }),
}));
vi.mock("@/lib/stripe", () => ({
  getStripeClient: () => ({
    paymentIntents: { retrieve: mocks.retrievePi },
  }),
}));
vi.mock("@servyn/db", () => ({
  withTransaction: async (fn: (tx: unknown) => Promise<unknown>) => fn({}),
}));
vi.mock("@servyn/domain-commerce", () => ({
  createCommerceRepository: () => ({
    findOrderById: mocks.findOrderById,
    updateOrderStatus: mocks.updateOrderStatus,
    clearCartForUser: mocks.clearCartForUser,
  }),
}));
vi.mock("@servyn/domain-payments", () => ({
  createPaymentsRepository: () => ({
    findPaymentByOrderId: mocks.findPaymentByOrderId,
    findPaymentByBookingId: mocks.findPaymentByBookingId,
    updatePaymentState: mocks.updatePaymentState,
  }),
  transitionPayment: (_from: string, ev: { type: string }) =>
    ev.type === "payment_captured" ? "held" : "processing",
}));
vi.mock("@servyn/domain-booking", () => ({
  createBookingRepository: () => ({
    findBookingById: mocks.findBookingById,
    attachPaymentToBooking: mocks.attachPaymentToBooking,
    applyTransition: mocks.applyTransition,
  }),
}));

import { reconcileBookingPaymentIntent, reconcileOrderPaymentIntent } from "./stripe-reconcile";

describe("stripe-reconcile", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("reconciles a pending order when Stripe PaymentIntent succeeded", async () => {
    const order = {
      id: asOrderId("ord_1"),
      customerId: asUserId("usr_1"),
      status: "pending",
      paymentIntentId: "pi_1",
      delivery: { statusHistory: [] },
    };
    mocks.findOrderById.mockResolvedValue(order);
    mocks.retrievePi.mockResolvedValue({ id: "pi_1", status: "succeeded" });
    mocks.findPaymentByOrderId.mockResolvedValue({
      id: asPaymentId("pay_1"),
      state: "processing",
    });

    const changed = await reconcileOrderPaymentIntent("ord_1", {} as never);
    expect(changed).toBe(true);
    expect(mocks.updatePaymentState).toHaveBeenCalledWith(
      asPaymentId("pay_1"),
      "held",
      expect.objectContaining({ heldAt: expect.any(Date) }),
    );
    expect(mocks.updateOrderStatus).toHaveBeenCalledWith(
      asOrderId("ord_1"),
      "confirmed",
      expect.objectContaining({ statusHistory: expect.any(Array) }),
    );
    expect(mocks.clearCartForUser).toHaveBeenCalledWith(asUserId("usr_1"));
  });

  it("skips order mutation inside transaction if already confirmed by webhook", async () => {
    mocks.findOrderById
      .mockResolvedValueOnce({
        id: asOrderId("ord_1"),
        customerId: asUserId("usr_1"),
        status: "pending",
        paymentIntentId: "pi_1",
        delivery: { statusHistory: [] },
      })
      .mockResolvedValueOnce({
        id: asOrderId("ord_1"),
        customerId: asUserId("usr_1"),
        status: "confirmed",
        paymentIntentId: "pi_1",
        delivery: { statusHistory: [] },
      });
    mocks.retrievePi.mockResolvedValue({ id: "pi_1", status: "succeeded" });

    const changed = await reconcileOrderPaymentIntent("ord_1", {} as never);
    expect(changed).toBe(false);
    expect(mocks.updateOrderStatus).not.toHaveBeenCalled();
  });

  it("reconciles an accepted booking when Stripe PaymentIntent succeeded", async () => {
    const booking = {
      id: asBookingId("bk_1"),
      customerId: asUserId("usr_1"),
      status: "accepted",
    };
    const payment = {
      id: asPaymentId("pay_2"),
      state: "processing",
      stripePaymentIntentId: "pi_2",
    };
    mocks.findBookingById.mockResolvedValue(booking);
    mocks.findPaymentByBookingId.mockResolvedValue(payment);
    mocks.retrievePi.mockResolvedValue({ id: "pi_2", status: "succeeded" });

    const changed = await reconcileBookingPaymentIntent("bk_1", {} as never);
    expect(changed).toBe(true);
    expect(mocks.attachPaymentToBooking).toHaveBeenCalledWith(
      asBookingId("bk_1"),
      asPaymentId("pay_2"),
    );
    expect(mocks.applyTransition).toHaveBeenCalled();
  });
});
