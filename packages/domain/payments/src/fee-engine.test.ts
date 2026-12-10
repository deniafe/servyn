import { describe, it, expect } from "vitest";
import { money } from "@servyn/core";
import { computeFee, feeLineLabel } from "./fee-engine.js";

describe("computeFee", () => {
  it("computes on_top fee (customer pays gross + fee; vendor receives gross)", () => {
    const res = computeFee(money(10000), { model: "on_top", pctBps: 1000 });
    expect(res.platformFee.amountMinor).toBe(1000);
    expect(res.vendorShare.amountMinor).toBe(10000);
    expect(res.customerTotal.amountMinor).toBe(11000);
  });

  it("computes taken_out fee (customer pays gross; vendor receives gross - fee)", () => {
    const res = computeFee(money(10000), { model: "taken_out", pctBps: 1000 });
    expect(res.platformFee.amountMinor).toBe(1000);
    expect(res.vendorShare.amountMinor).toBe(9000);
    expect(res.customerTotal.amountMinor).toBe(10000);
  });

  it("applies active fee waiver override (0 bps = fee-free)", () => {
    const res = computeFee(
      money(10000),
      { model: "on_top", pctBps: 1000 },
      { feeOverrideBps: 0 },
    );
    expect(res.platformFee.amountMinor).toBe(0);
    expect(res.vendorShare.amountMinor).toBe(10000);
    expect(res.customerTotal.amountMinor).toBe(10000);
  });

  it("rounds half-up on odd pence", () => {
    // 10% of 15p = 1.5p → 2p
    const res = computeFee(money(15), { model: "on_top", pctBps: 1000 });
    expect(res.platformFee.amountMinor).toBe(2);
    expect(res.customerTotal.amountMinor).toBe(17);
  });

  it("returns appropriate fee line labels", () => {
    expect(feeLineLabel({ model: "on_top", pctBps: 1000 })).toContain("on top");
    expect(feeLineLabel({ model: "taken_out", pctBps: 1000 })).toContain("Included");
  });
});
