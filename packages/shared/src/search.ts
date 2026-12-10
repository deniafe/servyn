import { z } from "zod";

// ─── Search params ────────────────────────────────────────────────────────────

const emptyToUndefined = (val: unknown): unknown =>
  typeof val === "string" && val.trim() === "" ? undefined : val;

const optionalBooleanParam = z.preprocess((val) => {
  if (val === undefined || val === null) return undefined;
  if (typeof val === "boolean") return val;
  if (typeof val === "string") {
    const trimmed = val.trim().toLowerCase();
    if (trimmed === "") return undefined;
    if (trimmed === "true" || trimmed === "1") return true;
    if (trimmed === "false" || trimmed === "0") return false;
  }
  return val;
}, z.boolean().optional());

export const ServiceSearchParamsSchema = z.object({
  q: z.string().max(200).optional(),
  category: z.string().max(100).optional(),
  location: z.string().max(100).optional(),
  maxPrice: z.preprocess(
    emptyToUndefined,
    z.coerce.number().int().min(0).max(10_000_00).optional(),
  ), // pence
  minRating: z.preprocess(emptyToUndefined, z.coerce.number().min(0).max(5).optional()),
  verifiedOnly: optionalBooleanParam,
  /** Accepted but ignored server-side until U11 wires availability. */
  availableThisWeek: optionalBooleanParam,
  sortBy: z.enum(["relevance", "rating", "price_asc", "price_desc"]).optional(),
  page: z.preprocess(emptyToUndefined, z.coerce.number().int().min(1).default(1)),
  limit: z.preprocess(emptyToUndefined, z.coerce.number().int().min(1).max(50).default(20)),
});

export type ServiceSearchParams = z.infer<typeof ServiceSearchParamsSchema>;

// ─── Result DTO ───────────────────────────────────────────────────────────────

export const ServiceSearchResultDtoSchema = z.object({
  serviceId: z.string(),
  serviceTitle: z.string(),
  serviceDescription: z.string().nullable(),
  priceMinor: z.number().int(),
  durationMinutes: z.number().int(),
  categorySlug: z.string(),
  categoryName: z.string(),
  vendorSlug: z.string(),
  vendorName: z.string(),
  /** Stored as integer × 100 in DB; returned here as a display float (e.g. 4.5). */
  ratingAvg: z.number().nullable(),
  ratingCount: z.number().int(),
  verificationStatus: z.enum(["unverified", "pending", "verified", "rejected"]),
  area: z.string().nullable(),
  /** Coarsened to 2 decimal places (~1.1 km) for privacy. */
  lat: z.number().nullable(),
  lng: z.number().nullable(),
  /** ts_rank relevance score — only present when q was supplied. */
  tsRank: z.number().nullable(),
});

export type ServiceSearchResultDto = z.infer<typeof ServiceSearchResultDtoSchema>;

// ─── Response envelope ────────────────────────────────────────────────────────

export const ServiceSearchResponseSchema = z.object({
  results: z.array(ServiceSearchResultDtoSchema),
  total: z.number().int(),
  page: z.number().int(),
  limit: z.number().int(),
});

export type ServiceSearchResponse = z.infer<typeof ServiceSearchResponseSchema>;
