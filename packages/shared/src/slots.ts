import { z } from "zod";

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Validate that a string is both `YYYY-MM-DD` and a real calendar date
 * (rejects `"2026-99-99"` and rollover dates like `"2026-02-31"`).
 */
export function isValidIsoDate(val: string): boolean {
  if (!ISO_DATE_RE.test(val)) return false;
  const [y, m, d] = val.split("-").map(Number);
  if (y === undefined || m === undefined || d === undefined) return false;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

// ── Slots DTOs (U11) ──────────────────────────────────────────────────────────

export const SlotsDtoSchema = z.object({
  date: z.string().refine(isValidIsoDate, "date must be a valid YYYY-MM-DD calendar date"),
  slots: z.array(z.string().datetime({ offset: true })),
});
export type SlotsDto = z.infer<typeof SlotsDtoSchema>;

export const SlotsResponseSchema = z.object({
  serviceId: z.string(),
  from: z.string(),
  to: z.string(),
  days: z.array(SlotsDtoSchema),
});
export type SlotsResponse = z.infer<typeof SlotsResponseSchema>;

export const SlotsQuerySchema = z.object({
  from: z.string().refine(isValidIsoDate, "from must be a valid YYYY-MM-DD calendar date"),
  to: z.string().refine(isValidIsoDate, "to must be a valid YYYY-MM-DD calendar date"),
});
export type SlotsQuery = z.infer<typeof SlotsQuerySchema>;
