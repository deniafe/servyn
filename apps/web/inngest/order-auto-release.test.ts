/**
 * Unit tests for the U28 Inngest auto-release function (orderAutoRelease).
 * Tests sleep scheduling, eligibility guards (payment state + open return),
 * missing Stripe Connect account skip, and full transfer + notification flow.
 */

import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@servyn/db", () => ({
  getDb: vi.fn(),
  withTransaction: vi.fn(async (fn: (tx: unknown) => Promise<unknown>) => fn({})),
}));
vi.mock("@servyn/domain-commerce", () => ({ createCommerceRepository: vi.fn() }));
vi.mock("@servyn/domain-catalog", () => ({ createVendorRepository: vi.fn() }));
vi.mock("@servyn/domain-identity", () => ({ createIdentityRepository: vi.fn() }));
vi.mock("@servyn/domain-payments", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@servyn/domain-payments")>();
  return {
    ...actual,
    createPaymentsRepository: vi.fn(),
  };
});
vi.mock("@servyn/observability", () => ({
  createLogger: () => ({ info: vi.fn(), warn: vi.fn(), error: vi.fn() }),
}));

const { mockTransfersCreate, mockInngestSend } = vi.hoisted(() => ({
  mockTransfersCreate: vi.fn(),
  mockInngestSend: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("@/lib/stripe", () => ({
  getStripeClient: () => ({
    transfers: { create: mockTransfersCreate },
  }),
}));

vi.mock("./client", () => ({
  inngest: {
    createFunction: vi.fn((_opts: unknown, _trigger: unknown, handler: unknown) => ({
      fn: handler,
    })),
    send: mockInngestSend,
  },
}));

import { getDb } from "@servyn/db";
import { createCommerceRepository } from "@servyn/domain-commerce";
import { createVendorRepository } from "@servyn/domain-catalog";
import { createIdentityRepository } from "@servyn/domain-identity";
import { createPaymentsRepository } from "@servyn/domain-payments";
import { orderAutoRelease } from "./order-auto-release";

function setupContext({
  paymentState = "releasable" as string | null,
  orderStatus = "delivered",
  returnRequestedAt = null as Date | null,
  stripeAccountId = "acct_seller_123" as string | null,
  sellerEmail = "seller@example.com" as string | null,
} = {}) {
  vi.mocked(getDb).mockReturnValue({} as ReturnType<typeof getDb>);

  const payment = paymentState
    ? {
        id: "01JPAYMENT000000000001",
        orderId: "01JORDER00000000000001",
        state: paymentState,
        vendorShare: { amountMinor: 4500 },
      }
    : null;

  const updatePaymentState = vi.fn().mockResolvedValue(undefined);
  const insertTransfer = vi.fn().mockResolvedValue(undefined);

  vi.mocked(createPaymentsRepository).mockReturnValue({
    findPaymentById: vi.fn().mockResolvedValue(payment),
    updatePaymentState,
    insertTransfer,
  } as unknown as ReturnType<typeof createPaymentsRepository>);

  vi.mocked(createCommerceRepository).mockReturnValue({
    findOrderById: vi.fn().mockResolvedValue({
      id: "01JORDER00000000000001",
      sellerId: "01JSELLER0000000000001",
      customerId: "01JCUSTOMER00000000001",
      status: orderStatus,
      returnRequestedAt,
    }),
  } as unknown as ReturnType<typeof createCommerceRepository>);

  vi.mocked(createVendorRepository).mockReturnValue({
    findVendorProfileByUserId: vi.fn().mockResolvedValue(
      stripeAccountId ? { id: "01JVENDOR0000000000001", stripeAccountId } : { id: "01JVENDOR0000000000001", stripeAccountId: null },
    ),
  } as unknown as ReturnType<typeof createVendorRepository>);

  vi.mocked(createIdentityRepository).mockReturnValue({
    findUserById: vi.fn().mockResolvedValue(sellerEmail ? { email: sellerEmail } : null),
  } as unknown as ReturnType<typeof createIdentityRepository>);

  return { updatePaymentState, insertTransfer };
}

async function runOrderAutoRelease(data?: Record<string, unknown>) {
  const step = {
    run: vi.fn(async (_id: string, fn: () => Promise<unknown>) => fn()),
    sleep: vi.fn(async () => undefined),
    sleepUntil: vi.fn(async () => undefined),
  };
  const handler = (orderAutoRelease as unknown as { fn: (ctx: unknown) => Promise<unknown> }).fn;
  const result = await handler({
    event: {
      id: "evt_order_release_1",
      data: data ?? {
        paymentId: "01JPAYMENT000000000001",
        orderId: "01JORDER00000000000001",
        releaseAt: "2027-07-10T10:00:00.000Z",
      },
    },
    step,
  });
  return { result, step };
}

describe("orderAutoRelease (U28)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("skips when payment is missing, held, or refunded", async () => {
    for (const state of [null, "held", "refunded"] as const) {
      setupContext({ paymentState: state });
      const { result, step } = await runOrderAutoRelease();
      expect(result).toEqual({
        skipped: true,
        reason: `payment state is ${state ?? "missing"}`,
      });
      expect(step.sleepUntil).toHaveBeenCalledTimes(1);
      expect(mockTransfersCreate).not.toHaveBeenCalled();
      expect(mockInngestSend).not.toHaveBeenCalled();
    }
  });

  it("skips when order has an open return request", async () => {
    setupContext({
      paymentState: "releasable",
      orderStatus: "delivered",
      returnRequestedAt: new Date("2027-07-05T10:00:00.000Z"),
    });
    const { result } = await runOrderAutoRelease();
    expect(result).toEqual({ skipped: true, reason: "open return request" });
    expect(mockTransfersCreate).not.toHaveBeenCalled();
    expect(mockInngestSend).not.toHaveBeenCalled();
  });

  it("skips and does not notify seller when seller has no Stripe Connect account", async () => {
    setupContext({
      paymentState: "releasable",
      orderStatus: "delivered",
      stripeAccountId: null,
    });
    const { result } = await runOrderAutoRelease();
    expect(result).toEqual({ skipped: true, reason: "no_stripe_connect_account" });
    expect(mockTransfersCreate).not.toHaveBeenCalled();
    expect(mockInngestSend).not.toHaveBeenCalled();
  });

  it("transfers funds, transitions releasable → released, and notifies seller with email", async () => {
    const { updatePaymentState, insertTransfer } = setupContext({
      paymentState: "releasable",
      orderStatus: "delivered",
      stripeAccountId: "acct_seller_123",
      sellerEmail: "seller@example.com",
    });
    mockTransfersCreate.mockResolvedValue({ id: "tr_test_123" });

    const { result } = await runOrderAutoRelease();
    expect(result).toEqual({
      released: true,
      paymentId: "01JPAYMENT000000000001",
      orderId: "01JORDER00000000000001",
    });

    expect(mockTransfersCreate).toHaveBeenCalledWith(
      {
        amount: 4500,
        currency: "gbp",
        destination: "acct_seller_123",
        metadata: {
          orderId: "01JORDER00000000000001",
          paymentId: "01JPAYMENT000000000001",
          releaseBasis: "delivery",
        },
      },
      { idempotencyKey: "order-release-01JPAYMENT000000000001" },
    );

    expect(insertTransfer).toHaveBeenCalledWith({
      paymentId: "01JPAYMENT000000000001",
      stripeTransferId: "tr_test_123",
      amount: { amountMinor: 4500 },
    });

    expect(updatePaymentState).toHaveBeenCalledWith(
      "01JPAYMENT000000000001",
      "released",
      expect.objectContaining({ releaseBasis: "delivery" }),
    );

    expect(mockInngestSend).toHaveBeenCalledWith(
      expect.objectContaining({
        name: "notification/send",
        data: expect.objectContaining({
          userId: "01JSELLER0000000000001",
          eventType: "order_payment_released",
          channels: ["in_app", "email"],
          email: expect.objectContaining({ to: "seller@example.com" }),
        }),
      }),
    );
  });
});
