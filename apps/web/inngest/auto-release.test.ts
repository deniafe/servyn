/**
 * Unit tests for the U15 Inngest auto-release function (bookingAutoRelease).
 * Tests `send-warning` state re-checks and `release-at-48h` retry idempotency.
 */

import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@servyn/db", () => ({ getDb: vi.fn() }));
vi.mock("@servyn/domain-booking", () => ({ createBookingRepository: vi.fn() }));
vi.mock("@servyn/domain-catalog", () => ({ createVendorRepository: vi.fn() }));
vi.mock("@servyn/domain-disputes", () => ({ createDisputesRepository: vi.fn() }));
vi.mock("@servyn/domain-identity", () => ({ createIdentityRepository: vi.fn() }));
vi.mock("@servyn/domain-payments", () => ({ createPaymentsRepository: vi.fn() }));
vi.mock("@servyn/observability", () => ({
  createLogger: () => ({ info: vi.fn(), warn: vi.fn(), error: vi.fn() }),
}));
vi.mock("@/lib/release-rules", () => ({ halfWindowDuration: () => "24h" }));
vi.mock("@/lib/release-service", () => ({ releaseHeldPayment: vi.fn() }));
vi.mock("@/lib/booking-events", () => ({ emitBookingEvent: vi.fn().mockResolvedValue(undefined) }));
vi.mock("@/lib/payout-emails", () => ({
  buildCompletionActionEmail: vi.fn(() => ({ subject: "Action", text: "Action" })),
  buildAutoReleaseWarningEmail: vi.fn(() => ({ subject: "Warn", text: "Warn" })),
  buildPayoutReleasedEmail: vi.fn(() => ({ subject: "Released", text: "Released" })),
}));
// Mock the inngest client so inngest.send() doesn't attempt a real API call.
// vi.hoisted ensures the spy is created before vi.mock factories run.
const { mockInngestSend } = vi.hoisted(() => ({
  mockInngestSend: vi.fn().mockResolvedValue(undefined),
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
import { createBookingRepository } from "@servyn/domain-booking";
import { createVendorRepository } from "@servyn/domain-catalog";
import { createDisputesRepository } from "@servyn/domain-disputes";
import { createIdentityRepository } from "@servyn/domain-identity";
import { createPaymentsRepository } from "@servyn/domain-payments";
import { releaseHeldPayment } from "@/lib/release-service";
import { bookingAutoRelease } from "./auto-release";

const AUTO_RELEASE_ISO = "2027-07-03T10:00:00.000Z";

function setupContext({
  bookingStatus = "vendor_complete",
  paymentState = "held" as string | null,
  autoReleaseAt = new Date(AUTO_RELEASE_ISO),
  openDispute = null as unknown,
} = {}) {
  vi.mocked(getDb).mockReturnValue({} as ReturnType<typeof getDb>);

  const booking = {
    id: "01JBOOKING000000000001",
    customerId: "01JCUSTOMER00000000001",
    vendorId: "01JVENDOR0000000000001",
    serviceId: "01JSERVICE000000000001",
    status: bookingStatus,
    grossPrice: { amountMinor: 10000 },
    vendorShare: { amountMinor: 9000 },
  };
  const applyTransition = vi.fn().mockResolvedValue({ booking: { ...booking, status: "completed" } });
  vi.mocked(createBookingRepository).mockReturnValue({
    findBookingById: vi.fn().mockResolvedValue(booking),
    applyTransition,
  } as unknown as ReturnType<typeof createBookingRepository>);

  vi.mocked(createVendorRepository).mockReturnValue({
    findVendorProfileById: vi.fn().mockResolvedValue({
      id: "01JVENDOR0000000000001",
      userId: "01JVENDORUSER000000001",
      businessName: "AfroGlow Studio",
    }),
    findServiceById: vi.fn().mockResolvedValue({ title: "Knotless Braids" }),
  } as unknown as ReturnType<typeof createVendorRepository>);

  vi.mocked(createIdentityRepository).mockReturnValue({
    findCustomerProfileByUserId: vi.fn().mockResolvedValue({ displayName: "Ada Lovelace" }),
    findUserById: vi.fn().mockResolvedValue({ email: "user@example.com" }),
  } as unknown as ReturnType<typeof createIdentityRepository>);

  vi.mocked(createPaymentsRepository).mockReturnValue({
    findPaymentByBookingId: vi.fn().mockResolvedValue(
      paymentState
        ? { id: "01JPAYMENT000000000001", state: paymentState, autoReleaseAt }
        : null,
    ),
  } as unknown as ReturnType<typeof createPaymentsRepository>);

  vi.mocked(createDisputesRepository).mockReturnValue({
    findOpenDisputeByBookingId: vi.fn().mockResolvedValue(openDispute),
  } as unknown as ReturnType<typeof createDisputesRepository>);

  return { applyTransition };
}

async function runAutoRelease() {
  const stepResults: Record<string, unknown> = {};
  const step = {
    run: vi.fn(async (id: string, fn: () => Promise<unknown>) => {
      const res = await fn();
      stepResults[id] = res;
      return res;
    }),
    sleep: vi.fn(async () => undefined),
  };
  const handler = (bookingAutoRelease as unknown as { fn: (ctx: unknown) => Promise<unknown> }).fn;
  const finalResult = await handler({
    event: {
      id: "evt_1",
      data: {
        bookingId: "01JBOOKING000000000001",
        vendorId: "01JVENDOR0000000000001",
        customerId: "01JCUSTOMER00000000001",
        autoReleaseAt: AUTO_RELEASE_ISO,
      },
    },
    step,
  });
  return { stepResults, finalResult };
}

describe("bookingAutoRelease (U15)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockInngestSend.mockResolvedValue(undefined);
  });

  it("skips send-warning when payment is not held, dispute is open, or autoReleaseAt changed", async () => {
    setupContext({ paymentState: "released" });
    vi.mocked(releaseHeldPayment).mockResolvedValue({
      released: true,
      alreadyReleased: true,
      decision: "already_released",
      paymentId: "01JPAYMENT000000000001",
    });
    const res1 = await runAutoRelease();
    expect(res1.stepResults["send-warning"]).toEqual({ sent: false, reason: "not_pending" });

    setupContext({ paymentState: "held", openDispute: { id: "01JDISP", state: "open" } });
    const res2 = await runAutoRelease();
    expect(res2.stepResults["send-warning"]).toEqual({ sent: false, reason: "not_pending" });

    setupContext({ paymentState: "held", autoReleaseAt: new Date("2027-07-04T10:00:00.000Z") });
    const res3 = await runAutoRelease();
    expect(res3.stepResults["send-warning"]).toEqual({ sent: false, reason: "not_pending" });
  });

  it("still completes booking on retry when payment was already released (regression #9)", async () => {
    const { applyTransition } = setupContext({ bookingStatus: "vendor_complete", paymentState: "released" });
    vi.mocked(releaseHeldPayment).mockResolvedValue({
      released: true,
      alreadyReleased: true,
      decision: "already_released",
      paymentId: "01JPAYMENT000000000001",
    });

    const { finalResult } = await runAutoRelease();

    expect(applyTransition).toHaveBeenCalledWith(
      expect.objectContaining({
        event: { type: "auto_release_complete" },
      }),
    );
    // Payout-released notification is now routed through inngest.send (fan-out).
    expect(mockInngestSend).toHaveBeenCalledWith(
      expect.objectContaining({ name: "notification/send" }),
    );
    expect(finalResult).toEqual({
      released: true,
      bookingId: "01JBOOKING000000000001",
      paymentId: "01JPAYMENT000000000001",
    });
  });

  it("skips release-at-48h when booking is already completed or disputed", async () => {
    const { applyTransition } = setupContext({ bookingStatus: "disputed" });
    const { finalResult } = await runAutoRelease();
    expect(releaseHeldPayment).not.toHaveBeenCalled();
    expect(applyTransition).not.toHaveBeenCalled();
    expect(finalResult).toEqual({ released: false, reason: "customer_acted" });
  });
});
