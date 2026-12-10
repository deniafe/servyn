import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { autoReleaseWindowMs, countdownParts, evaluateRelease, halfWindowDuration } from "./release-rules";

describe("evaluateRelease (U15 release guards)", () => {
  it("returns no_payment when there is no payment row", () => {
    expect(
      evaluateRelease({
        paymentState: null,
        hasOpenDispute: false,
        bookingStatus: "vendor_complete",
        basis: "completion_confirm",
      }),
    ).toEqual({
      outcome: "no_payment",
    });
  });

  it("treats an already-released payment as an idempotent success", () => {
    expect(
      evaluateRelease({
        paymentState: "released",
        hasOpenDispute: false,
        bookingStatus: "completed",
        basis: "completion_confirm",
      }),
    ).toEqual({
      outcome: "already_released",
    });
  });

  it("blocks release when a dispute is open, even from held", () => {
    expect(
      evaluateRelease({
        paymentState: "held",
        hasOpenDispute: true,
        bookingStatus: "vendor_complete",
        basis: "auto_48h",
      }),
    ).toEqual({
      outcome: "blocked_disputed",
    });
  });

  it("blocks release when booking status is invalid for the release basis", () => {
    for (const state of ["requested", "accepted", "confirmed", "in_progress", "cancelled", "refunded", "disputed"]) {
      expect(
        evaluateRelease({
          paymentState: "held",
          hasOpenDispute: false,
          bookingStatus: state,
          basis: "completion_confirm",
        }),
      ).toEqual({
        outcome: "blocked_wrong_state",
        state,
      });
    }
    expect(
      evaluateRelease({
        paymentState: "held",
        hasOpenDispute: false,
        bookingStatus: "completed",
        basis: "auto_48h",
      }),
    ).toEqual({
      outcome: "blocked_wrong_state",
      state: "completed",
    });
  });

  it("blocks release from terminal / non-held states", () => {
    for (const state of [
      "requires_payment",
      "processing",
      "refund_pending",
      "refunded",
      "disputed",
      "under_review",
      "error",
    ]) {
      expect(
        evaluateRelease({
          paymentState: state,
          hasOpenDispute: false,
          bookingStatus: "vendor_complete",
          basis: "auto_48h",
        }),
      ).toEqual({
        outcome: "not_held",
      });
    }
  });

  it("is eligible from held and releasable with no dispute", () => {
    expect(
      evaluateRelease({
        paymentState: "held",
        hasOpenDispute: false,
        bookingStatus: "vendor_complete",
        basis: "auto_48h",
      }),
    ).toEqual({
      outcome: "eligible",
    });
    expect(
      evaluateRelease({
        paymentState: "releasable",
        hasOpenDispute: false,
        bookingStatus: "completed",
        basis: "completion_confirm",
      }),
    ).toEqual({
      outcome: "eligible",
    });
  });
});

describe("countdownParts", () => {
  it("splits the remaining window into hours and minutes", () => {
    expect(countdownParts(47 * 3600_000 + 30 * 60_000)).toEqual({
      hours: 47,
      minutes: 30,
      expired: false,
    });
  });

  it("marks elapsed windows expired", () => {
    expect(countdownParts(0)).toEqual({ hours: 0, minutes: 0, expired: true });
    expect(countdownParts(-1000)).toEqual({ hours: 0, minutes: 0, expired: true });
  });
});

describe("autoReleaseWindowMs", () => {
  const ENV_KEYS = ["VERCEL_ENV", "SERVYN_AUTO_RELEASE_MS"] as const;
  let saved: Record<string, string | undefined>;

  beforeEach(() => {
    saved = {};
    for (const key of ENV_KEYS) {
      saved[key] = process.env[key];
    }
  });

  afterEach(() => {
    for (const key of ENV_KEYS) {
      if (saved[key] === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = saved[key];
      }
    }
  });

  it("defaults to 48 hours", () => {
    delete process.env["VERCEL_ENV"];
    delete process.env["SERVYN_AUTO_RELEASE_MS"];
    expect(autoReleaseWindowMs()).toBe(48 * 60 * 60 * 1000);
  });

  it("honours the dev override outside production", () => {
    process.env["VERCEL_ENV"] = "development";
    process.env["SERVYN_AUTO_RELEASE_MS"] = "60000";
    expect(autoReleaseWindowMs()).toBe(60_000);
  });

  it("ignores invalid overrides", () => {
    process.env["VERCEL_ENV"] = "development";
    process.env["SERVYN_AUTO_RELEASE_MS"] = "not-a-number";
    expect(autoReleaseWindowMs()).toBe(48 * 60 * 60 * 1000);
  });

  it("forces 48 hours in production regardless of the override", () => {
    process.env["VERCEL_ENV"] = "production";
    process.env["SERVYN_AUTO_RELEASE_MS"] = "1000";
    expect(autoReleaseWindowMs()).toBe(48 * 60 * 60 * 1000);
  });
});

describe("halfWindowDuration", () => {
  const ENV_KEYS = ["VERCEL_ENV", "SERVYN_AUTO_RELEASE_MS"] as const;
  let saved: Record<string, string | undefined>;

  beforeEach(() => {
    saved = {};
    for (const key of ENV_KEYS) {
      saved[key] = process.env[key];
    }
  });

  afterEach(() => {
    for (const key of ENV_KEYS) {
      if (saved[key] === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = saved[key];
      }
    }
  });

  it("returns '24h' by default", () => {
    delete process.env["VERCEL_ENV"];
    delete process.env["SERVYN_AUTO_RELEASE_MS"];
    expect(halfWindowDuration()).toBe("24h");
  });

  it("returns '24h' in production regardless of the override", () => {
    process.env["VERCEL_ENV"] = "production";
    process.env["SERVYN_AUTO_RELEASE_MS"] = "60000";
    expect(halfWindowDuration()).toBe("24h");
  });

  it("returns an ms string when the dev override is set", () => {
    process.env["VERCEL_ENV"] = "development";
    process.env["SERVYN_AUTO_RELEASE_MS"] = "60000";
    expect(halfWindowDuration()).toBe("30000ms");
  });

  it("returns '24h' when the override is invalid", () => {
    process.env["VERCEL_ENV"] = "development";
    process.env["SERVYN_AUTO_RELEASE_MS"] = "not-a-number";
    expect(halfWindowDuration()).toBe("24h");
  });
});
