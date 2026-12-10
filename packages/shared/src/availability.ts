import { z } from "zod";

// ── Primitive validators ──────────────────────────────────────────────────────

/** "HH:MM" or "HH:MM:SS" */
export const isoTimeStringSchema = z
  .string()
  .regex(/^\d{2}:\d{2}(:\d{2})?$/, "Must be HH:MM or HH:MM:SS");

/** "YYYY-MM-DD" */
export const isoDateStringSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Must be YYYY-MM-DD");

function toMinutes(t: string): number {
  const [h = "0", m = "0"] = t.split(":");
  return Number(h) * 60 + Number(m);
}

/** True when `end` is strictly after `start` (both HH:MM[:SS]). */
export function isEndAfterStart(start: string, end: string): boolean {
  return toMinutes(end) > toMinutes(start);
}

const END_AFTER_START = { message: "End time must be after start time.", path: ["end"] };

// ── Weekday rule ──────────────────────────────────────────────────────────────

export const WeekdayRuleSchema = z
  .object({
    weekday: z.number().int().min(0).max(6),
    start: isoTimeStringSchema,
    end: isoTimeStringSchema,
  })
  .refine((r) => isEndAfterStart(r.start, r.end), END_AFTER_START);
export type WeekdayRule = z.infer<typeof WeekdayRuleSchema>;

// ── Availability patch payload (discriminated union) ─────────────────────────

export const UpsertWeekdayRuleSchema = z
  .object({
    kind: z.literal("upsert_weekday_rule"),
    weekday: z.number().int().min(0).max(6),
    start: isoTimeStringSchema,
    end: isoTimeStringSchema,
    effectiveFrom: isoDateStringSchema.optional(),
    effectiveTo: isoDateStringSchema.optional(),
  })
  .refine((r) => isEndAfterStart(r.start, r.end), END_AFTER_START)
  .refine(
    (r) => !r.effectiveFrom || !r.effectiveTo || r.effectiveFrom <= r.effectiveTo,
    { message: "Applies-until must not be before applies-from.", path: ["effectiveTo"] },
  );

export const DeleteWeekdayRulesSchema = z.object({
  kind: z.literal("delete_weekday_rules"),
  weekday: z.number().int().min(0).max(6),
});

export const ReplaceAllRulesSchema = z.object({
  kind: z.literal("replace_all_rules"),
  rules: z.array(WeekdayRuleSchema).max(7),
});

export const AddExceptionSchema = z
  .object({
    kind: z.literal("add_exception"),
    dates: z.array(isoDateStringSchema).min(1).max(60),
    exceptionKind: z.enum(["unavailable", "available_override"]),
    start: isoTimeStringSchema.optional(),
    end: isoTimeStringSchema.optional(),
  })
  .refine(
    (r) =>
      r.exceptionKind !== "available_override" ||
      (!!r.start && !!r.end && isEndAfterStart(r.start, r.end)),
    { message: "Override hours need a start time before the end time.", path: ["end"] },
  );

export const DeleteExceptionSchema = z.object({
  kind: z.literal("delete_exception"),
  id: z.string().min(1),
});

export const AvailabilityPatchSchema = z.discriminatedUnion("kind", [
  UpsertWeekdayRuleSchema,
  DeleteWeekdayRulesSchema,
  ReplaceAllRulesSchema,
  AddExceptionSchema,
  DeleteExceptionSchema,
]);

export type AvailabilityPatch = z.infer<typeof AvailabilityPatchSchema>;
export type UpsertWeekdayRulePatch = z.infer<typeof UpsertWeekdayRuleSchema>;
export type DeleteWeekdayRulesPatch = z.infer<typeof DeleteWeekdayRulesSchema>;
export type ReplaceAllRulesPatch = z.infer<typeof ReplaceAllRulesSchema>;
export type AddExceptionPatch = z.infer<typeof AddExceptionSchema>;
export type DeleteExceptionPatch = z.infer<typeof DeleteExceptionSchema>;

// ── DTOs (GET response shapes) ────────────────────────────────────────────────

export const AvailabilityRuleDtoSchema = z.object({
  id: z.string(),
  vendorId: z.string(),
  weekday: z.number().int().min(0).max(6),
  start: z.string(),
  end: z.string(),
  effectiveFrom: z.string().nullable(),
  effectiveTo: z.string().nullable(),
  createdAt: z.string(),
});
export type AvailabilityRuleDto = z.infer<typeof AvailabilityRuleDtoSchema>;

export const AvailabilityExceptionDtoSchema = z.object({
  id: z.string(),
  vendorId: z.string(),
  date: z.string(), // ISO date string
  kind: z.enum(["unavailable", "available_override"]),
  start: z.string().nullable(),
  end: z.string().nullable(),
  createdAt: z.string(),
});
export type AvailabilityExceptionDto = z.infer<typeof AvailabilityExceptionDtoSchema>;
