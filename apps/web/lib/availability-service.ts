import "server-only";

import { getDb } from "@servyn/db";
import { asAvailabilityExceptionId, asVendorId } from "@servyn/core";
import { createBookingRepository } from "@servyn/domain-booking";
import type { AvailabilityPatch } from "@servyn/shared";
import { emitAvailabilityChanged, upcomingDates } from "@/lib/availability-dates";

export type ApplyPatchResult =
  | { readonly ok: true }
  | { readonly ok: false; readonly code: "NOT_FOUND"; readonly message: string };

const toDate = (iso: string): Date => new Date(`${iso}T00:00:00.000Z`);

/**
 * Single mutation path for vendor availability, shared by the REST route and the
 * page's server actions. Callers must already have authorised the vendor.
 * Emits `availability/changed` (never throws on emit failure).
 */
export async function applyAvailabilityPatch(
  vendorIdRaw: string,
  payload: AvailabilityPatch,
): Promise<ApplyPatchResult> {
  const vendorId = asVendorId(vendorIdRaw);
  const repo = createBookingRepository(getDb());
  let affectedDates: string[] = [];

  switch (payload.kind) {
    case "upsert_weekday_rule": {
      await repo.upsertWeekdayRule(
        vendorId,
        payload.weekday,
        { start: payload.start, end: payload.end },
        {
          effectiveFrom: payload.effectiveFrom ? toDate(payload.effectiveFrom) : null,
          effectiveTo: payload.effectiveTo ? toDate(payload.effectiveTo) : null,
        },
      );
      affectedDates = upcomingDates([payload.weekday]);
      break;
    }
    case "delete_weekday_rules": {
      await repo.deleteAvailabilityRulesByVendorAndWeekday(vendorId, payload.weekday);
      affectedDates = upcomingDates([payload.weekday]);
      break;
    }
    case "replace_all_rules": {
      await repo.replaceAllWeekdayRules(vendorId, payload.rules);
      affectedDates = upcomingDates();
      break;
    }
    case "add_exception": {
      const dates = payload.dates.map(toDate);
      await repo.deleteAvailabilityExceptionsByVendorAndDates(vendorId, dates);
      await repo.insertAvailabilityExceptions(
        dates.map((date) => ({
          vendorId,
          date,
          kind: payload.exceptionKind,
          start: payload.start ?? null,
          end: payload.end ?? null,
        })),
      );
      affectedDates = payload.dates;
      break;
    }
    case "delete_exception": {
      const deletedDate = await repo.deleteAvailabilityException(
        asAvailabilityExceptionId(payload.id),
        vendorId,
      );
      if (!deletedDate) {
        return { ok: false, code: "NOT_FOUND", message: "Date not found." };
      }
      affectedDates = [deletedDate];
      break;
    }
  }

  await emitAvailabilityChanged(vendorIdRaw, affectedDates);
  return { ok: true };
}
