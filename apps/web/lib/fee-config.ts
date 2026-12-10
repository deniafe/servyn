import "server-only";
import { z } from "zod/v4";
import type { FeeConfig } from "@servyn/domain-payments";

const FeeConfigEnvSchema = z.object({
  model: z.enum(["on_top", "taken_out"]).default("on_top"),
  pctBps: z.coerce.number().int().min(0).max(5000).default(1000),
});

/**
 * Fee configuration source (U13): environment-driven until U29's admin
 * fee-config endpoint lands. `computeFee` stays pure — only this thin
 * resolver changes later (spec 13.md, Decision 3).
 */
export function getFeeConfig(): FeeConfig {
  const parsed = FeeConfigEnvSchema.safeParse({
    model: process.env["SERVYN_FEE_MODEL"] || "on_top",
    pctBps: process.env["SERVYN_FEE_PCT_BPS"] ?? 1000,
  });
  if (!parsed.success) {
    return { model: "on_top", pctBps: 1000 };
  }
  return parsed.data;
}
