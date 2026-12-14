import { describe, it, expect } from "vitest";
import { AppError } from "@servyn/core";
import { transitionPayment, type PaymentFsmEvent } from "./payment-fsm.js";

describe("transitionPayment", () => {
  // ── Happy-path transitions ──────────────────────────────────────────────

  it("requires_payment + intent_created → processing", () => {
    const e: PaymentFsmEvent = {
      type: "intent_created",
      stripePaymentIntentId: "pi_test_123",
    };
    expect(transitionPayment("requires_payment", e)).toBe("processing");
  });

  it("processing + payment_captured → held", () => {
    expect(transitionPayment("processing", { type: "payment_captured" })).toBe("held");
  });

  it("held + release_requested → releasable", () => {
    expect(transitionPayment("held", { type: "release_requested" })).toBe("releasable");
  });

  it("releasable + transfer_completed → released", () => {
    expect(transitionPayment("releasable", { type: "transfer_completed" })).toBe("released");
  });

  it("held + refund_initiated → refund_pending", () => {
    expect(transitionPayment("held", { type: "refund_initiated" })).toBe("refund_pending");
  });

  it("releasable + refund_initiated → refund_pending", () => {
    expect(transitionPayment("releasable", { type: "refund_initiated" })).toBe("refund_pending");
  });

  it("refund_pending + refund_completed → refunded", () => {
    expect(transitionPayment("refund_pending", { type: "refund_completed" })).toBe("refunded");
  });

  it("held + dispute_opened → disputed", () => {
    expect(transitionPayment("held", { type: "dispute_opened" })).toBe("disputed");
  });

  it("disputed + admin_review → under_review", () => {
    expect(transitionPayment("disputed", { type: "admin_review" })).toBe("under_review");
  });

  it("under_review + dispute_resolved_release → releasable", () => {
    expect(transitionPayment("under_review", { type: "dispute_resolved_release" })).toBe(
      "releasable",
    );
  });

  it("under_review + dispute_resolved_refund → refund_pending", () => {
    expect(transitionPayment("under_review", { type: "dispute_resolved_refund" })).toBe(
      "refund_pending",
    );
  });

  it("processing + payment_failed → error", () => {
    expect(transitionPayment("processing", { type: "payment_failed" })).toBe("error");
  });

  it("requires_payment + payment_failed → error", () => {
    expect(transitionPayment("requires_payment", { type: "payment_failed" })).toBe("error");
  });

  // ── Invalid transitions throw AppError ─────────────────────────────────

  it("released + any event throws CONFLICT", () => {
    expect(() =>
      transitionPayment("released", { type: "payment_captured" }),
    ).toThrow(AppError);
    try {
      transitionPayment("released", { type: "payment_captured" });
    } catch (e) {
      expect(e).toBeInstanceOf(AppError);
      expect((e as AppError).code).toBe("CONFLICT");
    }
  });

  it("refunded + any event throws CONFLICT", () => {
    expect(() =>
      transitionPayment("refunded", { type: "refund_initiated" }),
    ).toThrow(AppError);
  });

  it("held + intent_created throws CONFLICT", () => {
    expect(() =>
      transitionPayment("held", {
        type: "intent_created",
        stripePaymentIntentId: "pi_test",
      }),
    ).toThrow(AppError);
  });

  it("requires_payment + payment_captured throws CONFLICT", () => {
    expect(() =>
      transitionPayment("requires_payment", { type: "payment_captured" }),
    ).toThrow(AppError);
  });

  it("processing + release_requested throws CONFLICT", () => {
    expect(() =>
      transitionPayment("processing", { type: "release_requested" }),
    ).toThrow(AppError);
  });

  it("error (terminal) + any event throws CONFLICT", () => {
    expect(() =>
      transitionPayment("error", { type: "intent_created", stripePaymentIntentId: "pi_x" }),
    ).toThrow(AppError);
  });
});
