"use server";

import { revalidatePath } from "next/cache";
import { createLogger } from "@servyn/observability";
import { AvailabilityPatchSchema, type AvailabilityPatch } from "@servyn/shared";
import { requireRole } from "@/lib/auth";
import { applyAvailabilityPatch } from "@/lib/availability-service";

const logger = createLogger({ service: "web", module: "vendor.availability.actions" });

export type AvailabilityActionResult<T> =
  | { readonly ok: true; readonly data: T }
  | { readonly ok: false; readonly error: { readonly code: string; readonly message: string } };

type DistributiveOmitKind<T> = T extends { kind: string } ? Omit<T, "kind"> : never;

/** Shared flow: auth → validate → apply → revalidate. */
async function run(
  kind: AvailabilityPatch["kind"],
  input: unknown,
): Promise<AvailabilityActionResult<void>> {
  const gate = await requireRole("vendor", { requireMfa: false });
  if (!gate.allowed) {
    return { ok: false, error: { code: "FORBIDDEN", message: "Vendor role required." } };
  }
  const vendor = gate.session.identity.vendorProfile;
  if (!vendor) {
    return { ok: false, error: { code: "NOT_FOUND", message: "Vendor profile not found." } };
  }

  const parsed = AvailabilityPatchSchema.safeParse({
    ...(input as Record<string, unknown>),
    kind,
  });
  if (!parsed.success) {
    return {
      ok: false,
      error: {
        code: "VALIDATION_ERROR",
        message: parsed.error.issues[0]?.message ?? "Invalid data.",
      },
    };
  }

  try {
    const result = await applyAvailabilityPatch(vendor.id as string, parsed.data);
    if (!result.ok) {
      return { ok: false, error: { code: result.code, message: result.message } };
    }
    logger.info("availability updated", { vendorId: vendor.id, kind });
    revalidatePath("/vendor/availability");
    return { ok: true, data: undefined };
  } catch (err) {
    logger.error("availability update failed", {
      vendorId: vendor.id,
      kind,
      error: err instanceof Error ? err.message : "unknown",
    });
    return { ok: false, error: { code: "INTERNAL_ERROR", message: "Could not save changes." } };
  }
}

export async function upsertWeekdayRuleAction(
  input: DistributiveOmitKind<Extract<AvailabilityPatch, { kind: "upsert_weekday_rule" }>>,
): Promise<AvailabilityActionResult<void>> {
  return run("upsert_weekday_rule", input);
}

export async function deleteWeekdayRulesAction(
  weekday: number,
): Promise<AvailabilityActionResult<void>> {
  return run("delete_weekday_rules", { weekday });
}

export async function replaceAllRulesAction(
  rules: Array<{ weekday: number; start: string; end: string }>,
): Promise<AvailabilityActionResult<void>> {
  return run("replace_all_rules", { rules });
}

export async function addExceptionAction(
  input: DistributiveOmitKind<Extract<AvailabilityPatch, { kind: "add_exception" }>>,
): Promise<AvailabilityActionResult<void>> {
  return run("add_exception", input);
}

export async function deleteExceptionAction(id: string): Promise<AvailabilityActionResult<void>> {
  return run("delete_exception", { id });
}
