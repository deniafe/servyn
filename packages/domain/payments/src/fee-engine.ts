import { money, type Money } from "@servyn/core";

export type FeeModel = "on_top" | "taken_out";

export interface FeeConfig {
  readonly model: FeeModel;
  /** Platform fee in basis points (1000 = 10%). */
  readonly pctBps: number;
}

/** Structural subset of the FeeWaiver domain type (avoids a domain cross-import). */
export interface FeeWaiverLike {
  readonly feeOverrideBps: number;
}

export interface FeeBreakdown {
  readonly platformFee: Money;
  readonly vendorShare: Money;
  readonly customerTotal: Money;
}

/**
 * The only fee logic in the codebase (architecture §11.4, AD-07).
 * on_top:     customer pays gross + fee; vendor receives gross.
 * taken_out:  customer pays gross; vendor receives gross - fee.
 * An active waiver replaces the platform pct (e.g. 0 bps = fee-free).
 */
export function computeFee(
  gross: Money,
  config: FeeConfig,
  waiver?: FeeWaiverLike | null,
): FeeBreakdown {
  const effectiveBps = waiver ? waiver.feeOverrideBps : config.pctBps;
  // Integer pence with half-up rounding — no float drift (code-standard §8).
  const feeMinor = Math.floor((gross.amountMinor * effectiveBps + 5000) / 10000);

  if (config.model === "on_top") {
    return {
      platformFee: money(feeMinor),
      vendorShare: money(gross.amountMinor),
      customerTotal: money(gross.amountMinor + feeMinor),
    };
  }
  return {
    platformFee: money(feeMinor),
    vendorShare: money(gross.amountMinor - feeMinor),
    customerTotal: money(gross.amountMinor),
  };
}

/** Human label for the fee line in the price breakdown, per fee model. */
export function feeLineLabel(config: FeeConfig): string {
  return config.model === "on_top"
    ? "Servyn booking fee (added on top)"
    : "Included Servyn fee";
}
