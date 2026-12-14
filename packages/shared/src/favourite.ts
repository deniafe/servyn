import { z } from "zod/v4";

/** Minimal public representation of a saved vendor returned from GET /api/v1/favourites. */
export const FavouriteVendorSchema = z.object({
  favouriteId: z.string(),
  vendorId: z.string(),
  vendorSlug: z.string(),
  businessName: z.string(),
  /** ratingAvg stored as integer * 100 (e.g. 450 = 4.50). Null means no reviews. */
  ratingAvg: z.number().nullable(),
  ratingCount: z.number().int().nonnegative(),
  verificationStatus: z.string(),
  savedAt: z.string(), // ISO timestamp
  /** First active service for the "Book now" CTA. Null if none. */
  service: z
    .object({
      serviceId: z.string(),
      serviceTitle: z.string(),
      startingPriceMinor: z.number().int().nonnegative(),
    })
    .nullable(),
});

export type FavouriteVendor = z.infer<typeof FavouriteVendorSchema>;

/**
 * Shape of the items array inside the API envelope.
 * The route returns: { ok: true, data: { items: [...] } }
 * This schema describes the `data` payload only — unwrap `data` before parsing.
 */
export const FavouriteListResponseSchema = z.object({
  items: z.array(FavouriteVendorSchema),
});

export type FavouriteListResponse = z.infer<typeof FavouriteListResponseSchema>;

export const ToggleFavouriteBodySchema = z.object({
  vendorId: z.string().min(1, "vendorId is required"),
});

export type ToggleFavouriteBody = z.infer<typeof ToggleFavouriteBodySchema>;
