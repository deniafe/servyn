/**
 * Unit tests for the U15 release orchestrator (release-service.ts).
 * All external I/O is mocked — these are pure logic tests.
 */

import { describe, it, expect, vi, beforeEach } from "vitest";

// ── Mocks (must be declared before the module-under-test is imported) ─────────

vi.mock("server-only", () => ({}));

// Mock getDb so the module loads without a real DB connection.
vi.mock("@servyn/db", () => ({
  getDb: vi.fn(),
}));

// Mock domain repositories.
vi.mock("@servyn/domain-booking", () => ({
  createBookingRepository: vi.fn(),
}));
vi.mock("@servyn/domain-catalog", () => ({
  createVendorRepository: vi.fn(),
}));
vi.mock("@servyn/domain-disputes", () => ({
  createDisputesRepository: vi.fn(),
}));
vi.mock("@servyn/domain-payments", () => ({
  createPaymentsRepository: vi.fn(),
  transitionPayment: vi.fn((state: string, event: { type: string }) => {
    if (event.type === "release_requested") return "releasable";
    if (event.type === "transfer_completed") return "released";
    return state;
  }),
}));
vi.mock("@servyn/observability", () => ({
  createLogger: () => ({ info: vi.fn(), warn: vi.fn(), error: vi.fn() }),
  getFeatureFlag: vi.fn().mockResolvedValue(false),
}));
vi.mock("@/lib/booking-events", () => ({ emitBookingEvent: vi.fn().mockResolvedValue(undefined) }));
vi.mock("@/lib/payment-service", () => ({
  createPaymentService: vi.fn(),
  createTransfersService: vi.fn(),
}));
vi.mock("@/lib/payments-mode", () => ({ resolveReleaseMode: vi.fn() }));
vi.mock("@/lib/stripe", () => ({ getStripeClient: vi.fn() }));

import { getDb } from "@servyn/db";
import { createBookingRepository } from "@servyn/domain-booking";
import { createVendorRepository } from "@servyn/domain-catalog";
import { createDisputesRepository } from "@servyn/domain-disputes";
import { createPaymentsRepository } from "@servyn/domain-payments";
import { createTransfersService } from "@/lib/payment-service";
import { resolveReleaseMode } from "@/lib/payments-mode";
import { emitBookingEvent } from "@/lib/booking-events";
import { releaseHeldPayment } from "./release-service";

// ── Shared test fixtures ──────────────────────────────────────────────────────

function makeBooking(overrides: Record<string, unknown> = {}) {
  return {
    id: "01JBOOKING000000000001",
    customerId: "01JUSER000000000000001",
    vendorId: "01JVENDOR00000000000001",
    serviceId: "01JSERVICE0000000000001",
    status: "vendor_complete",
    scheduledAt: new Date("2027-07-01T10:00:00Z"),
    grossPrice: { amountMinor: 10000, currency: "GBP" },
    vendorShare: { amountMinor: 9000, currency: "GBP" },
    platformFee: { amountMinor: 1000, currency: "GBP" },
    ...overrides,
  };
}

function makePayment(state: string, overrides: Record<string, unknown> = {}) {
  return {
    id: "01JPAYMENT0000000000001",
    bookingId: "01JBOOKING000000000001",
    state,
    amount: { amountMinor: 10000, currency: "GBP" },
    vendorShare: { amountMinor: 9000, currency: "GBP" },
    platformFee: { amountMinor: 1000, currency: "GBP" },
    heldAt: new Date(),
    releasableAt: null,
    releasedAt: null,
    releaseBasis: null,
    autoReleaseAt: new Date(Date.now() + 48 * 3600_000),
    stripePaymentIntentId: null,
    ...overrides,
  };
}

function setupMocks({
  booking = makeBooking(),
  payment = makePayment("held"),
  openDispute = null as unknown,
  mode = "test" as "real" | "test" | "unavailable",
} = {}) {
  vi.mocked(getDb).mockReturnValue({} as ReturnType<typeof getDb>);

  vi.mocked(createBookingRepository).mockReturnValue({
    findBookingById: vi.fn().mockResolvedValue(booking),
  } as unknown as ReturnType<typeof createBookingRepository>);

  const updatePaymentState = vi.fn().mockImplementation((id, state, extra) =>
    Promise.resolve({ ...payment, state, ...(extra ?? {}) }),
  );
  const insertTransfer = vi.fn().mockResolvedValue({ id: "01JTRANSFER000000000001" });
  vi.mocked(createPaymentsRepository).mockReturnValue({
    findPaymentByBookingId: vi.fn().mockResolvedValue(payment),
    findPaymentById: vi.fn().mockResolvedValue(payment),
    updatePaymentState,
    insertTransfer,
  } as unknown as ReturnType<typeof createPaymentsRepository>);

  vi.mocked(createDisputesRepository).mockReturnValue({
    findOpenDisputeByBookingId: vi.fn().mockResolvedValue(openDispute),
  } as unknown as ReturnType<typeof createDisputesRepository>);

  vi.mocked(createVendorRepository).mockReturnValue({
    findVendorProfileById: vi.fn().mockResolvedValue({ stripeAccountId: "acct_test" }),
  } as unknown as ReturnType<typeof createVendorRepository>);

  vi.mocked(resolveReleaseMode).mockReturnValue(mode);

  const transferToVendorTest = vi.fn().mockResolvedValue({ id: "01JTRANSFER000000000001" });
  vi.mocked(createTransfersService).mockReturnValue({
    transferToVendorTest,
  } as unknown as ReturnType<typeof createTransfersService>);

  return { updatePaymentState, insertTransfer, transferToVendorTest };
}

// ── Tests ─────────────────────────────────────────────────────────────────────

describe("releaseHeldPayment — guards", () => {
  beforeEach(() => vi.clearAllMocks());

  it("returns no_payment when there is no payment row", async () => {
    setupMocks({ payment: null as unknown as ReturnType<typeof makePayment> });
    vi.mocked(createPaymentsRepository).mockReturnValue({
      findPaymentByBookingId: vi.fn().mockResolvedValue(null),
    } as unknown as ReturnType<typeof createPaymentsRepository>);

    const result = await releaseHeldPayment({ bookingId: "01JBOOKING000000000001", basis: "completion_confirm" });
    expect(result.released).toBe(false);
    expect(result.decision).toBe("no_payment");
  });

  it("returns already_released and is idempotent when payment is already released", async () => {
    setupMocks({ payment: makePayment("released") });

    const r1 = await releaseHeldPayment({ bookingId: "01JBOOKING000000000001", basis: "completion_confirm" });
    const r2 = await releaseHeldPayment({ bookingId: "01JBOOKING000000000001", basis: "completion_confirm" });

    expect(r1.released).toBe(true);
    expect(r1.alreadyReleased).toBe(true);
    expect(r1.decision).toBe("already_released");
    // Second call is equally a no-op.
    expect(r2.alreadyReleased).toBe(true);
    // No transfer was attempted.
    expect(createTransfersService).not.toHaveBeenCalled();
  });

  it("returns blocked_disputed when an open dispute exists", async () => {
    setupMocks({
      payment: makePayment("held"),
      openDispute: { id: "01JDISPUTE00000000001", state: "open" },
    });

    const result = await releaseHeldPayment({ bookingId: "01JBOOKING000000000001", basis: "completion_confirm" });
    expect(result.released).toBe(false);
    expect(result.decision).toBe("blocked_disputed");
  });

  it("returns not_held when payment is in a non-releasable state", async () => {
    for (const state of ["requires_payment", "processing", "refunded", "disputed", "under_review"]) {
      setupMocks({ payment: makePayment(state) });
      const result = await releaseHeldPayment({ bookingId: "01JBOOKING000000000001", basis: "auto_48h" });
      expect(result.released).toBe(false);
      expect(result.decision).toBe("not_held");
    }
  });

  it("returns blocked_wrong_state when booking status is invalid for release", async () => {
    setupMocks({ booking: makeBooking({ status: "cancelled" }), payment: makePayment("held") });
    const cancelledRes = await releaseHeldPayment({
      bookingId: "01JBOOKING000000000001",
      basis: "completion_confirm",
    });
    expect(cancelledRes.released).toBe(false);
    expect(cancelledRes.decision).toBe("blocked_wrong_state");

    setupMocks({ booking: makeBooking({ status: "completed" }), payment: makePayment("held") });
    const autoCompletedRes = await releaseHeldPayment({
      bookingId: "01JBOOKING000000000001",
      basis: "auto_48h",
    });
    expect(autoCompletedRes.released).toBe(false);
    expect(autoCompletedRes.decision).toBe("blocked_wrong_state");
  });

  it("returns unavailable when no payment mode is active", async () => {
    setupMocks({ mode: "unavailable" });

    const result = await releaseHeldPayment({ bookingId: "01JBOOKING000000000001", basis: "completion_confirm" });
    expect(result.released).toBe(false);
    expect(result.decision).toBe("unavailable");
    // Payment stays held — no transfer attempted.
    expect(createTransfersService).not.toHaveBeenCalled();
  });
});

describe("releaseHeldPayment — test-mode happy path", () => {
  beforeEach(() => vi.clearAllMocks());

  it("transitions held → releasable → released, writes transfer, emits payments/released", async () => {
    const { updatePaymentState, transferToVendorTest } = setupMocks({ mode: "test" });

    const result = await releaseHeldPayment({ bookingId: "01JBOOKING000000000001", basis: "completion_confirm" });

    expect(result.released).toBe(true);
    expect(result.alreadyReleased).toBe(false);
    expect(result.decision).toBe("eligible");

    // held → releasable transition written.
    expect(updatePaymentState).toHaveBeenCalledWith(
      expect.any(String),
      "releasable",
      expect.objectContaining({ releasableAt: expect.any(Date), releaseBasis: "completion_confirm" }),
    );

    // Test-mode transfer called once with correct basis.
    expect(transferToVendorTest).toHaveBeenCalledWith(
      expect.any(String),
      "completion_confirm",
    );

    // Completion event emitted.
    expect(emitBookingEvent).toHaveBeenCalledWith("payments/released", expect.objectContaining({
      bookingId: "01JBOOKING000000000001",
    }));
  });

  it("auto_48h basis is recorded correctly on the transfer", async () => {
    const { transferToVendorTest } = setupMocks({ mode: "test" });

    await releaseHeldPayment({ bookingId: "01JBOOKING000000000001", basis: "auto_48h" });

    expect(transferToVendorTest).toHaveBeenCalledWith(expect.any(String), "auto_48h");
  });

  it("skips held → releasable transition when payment is already releasable", async () => {
    const { updatePaymentState } = setupMocks({
      mode: "test",
      payment: makePayment("releasable"),
    });

    const result = await releaseHeldPayment({ bookingId: "01JBOOKING000000000001", basis: "completion_confirm" });

    expect(result.released).toBe(true);
    // updatePaymentState should NOT have been called for the held→releasable step.
    const heldToReleasable = vi.mocked(updatePaymentState).mock.calls.find(
      ([, state]) => state === "releasable",
    );
    expect(heldToReleasable).toBeUndefined();
  });
});

describe("releaseHeldPayment — real-mode flag gating", () => {
  beforeEach(() => vi.clearAllMocks());

  it("does not call createTransfersService when mode is real", async () => {
    // Real mode is wired but guarded; createPaymentService is called instead.
    // This test just verifies createTransfersService is never reached in real mode.
    const { createPaymentService } = await import("@/lib/payment-service");
    vi.mocked(createPaymentService).mockReturnValue({
      transferToVendor: vi.fn().mockResolvedValue({ id: "01JTRANSFER000000000002" }),
    } as unknown as ReturnType<typeof createPaymentService>);

    setupMocks({ mode: "real" });

    await releaseHeldPayment({ bookingId: "01JBOOKING000000000001", basis: "completion_confirm" });

    expect(createTransfersService).not.toHaveBeenCalled();
  });
});
