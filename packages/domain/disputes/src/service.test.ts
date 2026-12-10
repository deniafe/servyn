import { describe, it, expect, vi } from "vitest";
import { createDisputesService } from "./service";
import { asDisputeId, asUserId, asBookingId } from "@servyn/core";

// ── Helpers ───────────────────────────────────────────────────────────────────

function makeDisputeId() {
  return asDisputeId("01JDISPUTE0000000000001");
}
function makeUserId(suffix = "1") {
  return asUserId(`01JUSER0000000000000${suffix.padStart(2, "0")}`);
}
function makeBookingId() {
  return asBookingId("01JBOOKING0000000000001");
}

function makeDispute(overrides: Record<string, unknown> = {}) {
  return {
    id: makeDisputeId(),
    bookingId: makeBookingId(),
    openedBy: makeUserId("1"),
    reason: "quality_issue" as const,
    description: "Braids came loose within two days.",
    state: "open" as const,
    openedAt: new Date("2027-07-01T10:00:00Z"),
    resolvedAt: null,
    reasonCode: null,
    adminNote: null,
    resolvedBy: null,
    refundMinor: null,
    transferMinor: null,
    createdAt: new Date("2027-07-01T10:00:00Z"),
    updatedAt: new Date("2027-07-01T10:00:00Z"),
    ...overrides,
  };
}

function makeAdminDetail(disputeOverrides: Record<string, unknown> = {}, paymentState = "disputed") {
  return {
    ...makeDispute(disputeOverrides),
    serviceTitle: "Box Braids",
    vendorName: "Amara Hair",
    customerName: "Adaeze N.",
    scheduledAt: new Date("2027-07-01T12:00:00Z"),
    paymentState,
    amountMinor: 5000,
    evidenceList: [],
    payment: paymentState
      ? {
          id: "01JPAYMENT0000000001",
          state: paymentState,
          amountMinor: 5000,
          vendorShareMinor: 4500,
          stripePaymentIntentId: null,
        }
      : null,
    vendorStripeAccountId: null,
    customerUserId: makeUserId("1"),
    vendorUserId: makeUserId("2"),
  };
}

function makeRepo(disputeOverrides: Record<string, unknown> = {}, paymentState = "disputed") {
  const dispute = makeDispute(disputeOverrides);
  const adminDetail = makeAdminDetail(disputeOverrides, paymentState);

  return {
    findDisputeById: vi.fn().mockResolvedValue(dispute),
    updateDisputeState: vi.fn().mockImplementation((_id: unknown, state: string, extra?: Record<string, unknown>) => Promise.resolve({
      ...dispute,
      state,
      ...(extra ?? {}),
    })),
    insertEvidence: vi.fn().mockResolvedValue({
      id: "01JEVIDENCE00000000001",
      disputeId: makeDisputeId(),
      submittedBy: makeUserId(),
      kind: "text" as const,
      objectKey: null,
      body: "My evidence text.",
      createdAt: new Date(),
    }),
    insertAuditLog: vi.fn().mockResolvedValue(undefined),
    findDisputeDetailForAdmin: vi.fn().mockResolvedValue(adminDetail),
    // Not needed for service unit tests but required to satisfy repo shape
    findDisputesByBookingId: vi.fn(),
    findOpenDisputeByBookingId: vi.fn(),
    findEvidenceByDisputeId: vi.fn(),
    insertDispute: vi.fn(),
    findDisputesByCustomerId: vi.fn(),
    findDisputesByVendorId: vi.fn(),
    findDisputesForAdmin: vi.fn(),
  };
}

// ── Tests ─────────────────────────────────────────────────────────────────────

describe("createDisputesService — submitEvidence", () => {
  it("inserts text evidence on an open dispute", async () => {
    const repo = makeRepo();
    const svc = createDisputesService(repo);

    const ev = await svc.submitEvidence({
      disputeId: makeDisputeId(),
      submittedBy: makeUserId(),
      kind: "text",
      body: "My evidence",
    });

    expect(repo.insertEvidence).toHaveBeenCalledOnce();
    expect(ev.kind).toBe("text");
  });

  it("throws VALIDATION_ERROR when no body or objectKey", async () => {
    const repo = makeRepo();
    const svc = createDisputesService(repo);

    await expect(
      svc.submitEvidence({
        disputeId: makeDisputeId(),
        submittedBy: makeUserId(),
        kind: "text",
      }),
    ).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
  });

  it("throws CONFLICT on a resolved dispute", async () => {
    const repo = makeRepo({ state: "resolved_customer" });
    const svc = createDisputesService(repo);

    await expect(
      svc.submitEvidence({
        disputeId: makeDisputeId(),
        submittedBy: makeUserId(),
        kind: "text",
        body: "too late",
      }),
    ).rejects.toMatchObject({ code: "CONFLICT" });
  });
});

describe("createDisputesService — withdrawDispute", () => {
  it("closes an open dispute and calls revertPaymentToHeld", async () => {
    const repo = makeRepo();
    const svc = createDisputesService(repo);
    const revert = vi.fn().mockResolvedValue(undefined);

    await svc.withdrawDispute({
      disputeId: makeDisputeId(),
      customerId: makeUserId("1"),
      revertPaymentToHeld: revert,
    });

    expect(revert).toHaveBeenCalledWith(expect.any(String));
    expect(repo.updateDisputeState).toHaveBeenCalledWith(
      makeDisputeId(),
      "closed",
      expect.objectContaining({ reasonCode: "withdrawn_by_customer" }),
    );
  });

  it("throws FORBIDDEN when a different user tries to withdraw", async () => {
    const repo = makeRepo();
    const svc = createDisputesService(repo);

    await expect(
      svc.withdrawDispute({
        disputeId: makeDisputeId(),
        customerId: makeUserId("99"),
      }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("throws CONFLICT when dispute is not open", async () => {
    const repo = makeRepo({ state: "under_review" });
    const svc = createDisputesService(repo);

    await expect(
      svc.withdrawDispute({
        disputeId: makeDisputeId(),
        customerId: makeUserId("1"),
      }),
    ).rejects.toMatchObject({ code: "CONFLICT" });
  });
});

describe("createDisputesService — escalateDispute", () => {
  it("escalates open dispute to under_review", async () => {
    const repo = makeRepo();
    const svc = createDisputesService(repo);

    await svc.escalateDispute(makeDisputeId());

    expect(repo.updateDisputeState).toHaveBeenCalledWith(makeDisputeId(), "under_review");
  });

  it("throws CONFLICT when dispute is not open", async () => {
    const repo = makeRepo({ state: "under_review" });
    const svc = createDisputesService(repo);

    await expect(svc.escalateDispute(makeDisputeId())).rejects.toMatchObject({
      code: "CONFLICT",
    });
  });
});

describe("createDisputesService — resolveDispute", () => {
  it("vendor_favour: computes amounts and calls executePayment + audit", async () => {
    const repo = makeRepo();
    const svc = createDisputesService(repo);
    const exec = vi.fn().mockResolvedValue(undefined);

    const result = await svc.resolveDispute({
      disputeId: makeDisputeId(),
      adminUserId: makeUserId("2"),
      outcome: "vendor_favour",
      reasonCode: "service_delivered",
      executePayment: exec,
    });

    expect(result.refundMinor).toBe(0);
    expect(result.transferMinor).toBe(4500); // vendorShare of 5000
    expect(exec).toHaveBeenCalledWith(
      expect.objectContaining({ outcome: "vendor_favour", refundMinor: 0, transferMinor: 4500 }),
    );
    expect(repo.insertAuditLog).toHaveBeenCalledOnce();
  });

  it("customer_favour: full refund amount", async () => {
    const repo = makeRepo();
    const svc = createDisputesService(repo);
    const exec = vi.fn().mockResolvedValue(undefined);

    const result = await svc.resolveDispute({
      disputeId: makeDisputeId(),
      adminUserId: makeUserId("2"),
      outcome: "customer_favour",
      reasonCode: "service_not_delivered",
      executePayment: exec,
    });

    expect(result.refundMinor).toBe(5000);
    expect(result.transferMinor).toBe(0);
  });

  it("partial: splits refund and transfer", async () => {
    const repo = makeRepo();
    const svc = createDisputesService(repo);
    const exec = vi.fn().mockResolvedValue(undefined);

    const result = await svc.resolveDispute({
      disputeId: makeDisputeId(),
      adminUserId: makeUserId("2"),
      outcome: "partial",
      refundMinor: 2500,
      reasonCode: "partial_fault",
      executePayment: exec,
    });

    expect(result.refundMinor).toBe(2500);
    // vendorShare (4500) - refund (2500) = 2000
    expect(result.transferMinor).toBe(2000);
  });

  it("partial: throws VALIDATION_ERROR when refundMinor missing", async () => {
    const repo = makeRepo();
    const svc = createDisputesService(repo);

    await expect(
      svc.resolveDispute({
        disputeId: makeDisputeId(),
        adminUserId: makeUserId("2"),
        outcome: "partial",
        reasonCode: "partial_fault",
        executePayment: vi.fn(),
      }),
    ).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
  });

  it("throws CONFLICT when dispute is already resolved", async () => {
    const repo = makeRepo({ state: "resolved_vendor" });
    const svc = createDisputesService(repo);

    await expect(
      svc.resolveDispute({
        disputeId: makeDisputeId(),
        adminUserId: makeUserId("2"),
        outcome: "vendor_favour",
        reasonCode: "service_delivered",
        executePayment: vi.fn(),
      }),
    ).rejects.toMatchObject({ code: "CONFLICT" });
  });
});
