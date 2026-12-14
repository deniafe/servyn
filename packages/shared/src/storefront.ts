import { z } from "zod";
import { ProductImageEntrySchema } from "./product";

// ─── Seller storefront content (U24) ──────────────────────────────────────────
// Stored as `seller_storefront` jsonb on vendor_profiles and parsed with this
// schema at the repository boundary — never handed to consumers raw.

export const SellerStorefrontSchema = z
  .object({
    bannerImages: z.array(ProductImageEntrySchema).max(6).default([]),
    returnsPolicy: z.string().max(2000).nullable().default(null),
    deliveryNote: z.string().max(500).nullable().default(null),
    dispatchDays: z.number().int().min(1).max(10).nullable().default(null),
  })
  .default({
    bannerImages: [],
    returnsPolicy: null,
    deliveryNote: null,
    dispatchDays: null,
  });
export type SellerStorefront = z.infer<typeof SellerStorefrontSchema>;

export const SellerStorefrontInputSchema = z.object({
  bannerImages: z.array(ProductImageEntrySchema).max(6),
  returnsPolicy: z.string().max(2000).nullable(),
  deliveryNote: z.string().max(500).nullable(),
  dispatchDays: z.number().int().min(1).max(10).nullable(),
});
export type SellerStorefrontInput = z.infer<typeof SellerStorefrontInputSchema>;

/** PATCH /api/v1/vendor/storefront body. `storefront` replaces the jsonb whole. */
export const StorefrontUpdateInputSchema = z.object({
  businessName: z.string().trim().min(2).max(100).optional(),
  description: z.string().max(500).nullable().optional(),
  storefront: SellerStorefrontInputSchema.optional(),
});
export type StorefrontUpdateInput = z.infer<typeof StorefrontUpdateInputSchema>;

export const StorefrontVerificationStatusSchema = z.enum([
  "unverified",
  "pending",
  "verified",
  "rejected",
]);
export type StorefrontVerificationStatus = z.infer<typeof StorefrontVerificationStatusSchema>;

export const StorefrontProductDtoSchema = z.object({
  id: z.string(),
  categoryId: z.string(),
  categorySlug: z.string(),
  slug: z.string(),
  title: z.string(),
  description: z.string().nullable(),
  priceMinor: z.number().int(),
  stock: z.number().int(),
  bulkOptions: z.array(
    z.object({
      minQty: z.number().int().positive(),
      priceMinor: z.number().int().nonnegative(),
      label: z.string().max(60).optional(),
    }),
  ),
  images: z.array(ProductImageEntrySchema),
  listingStatus: z.enum(["draft", "active", "paused", "deleted", "flagged", "edit_requested"]),
});
export type StorefrontProductDto = z.infer<typeof StorefrontProductDtoSchema>;

/** Public seller storefront payload (GET /api/v1/sellers/[slug]). */
export const StorefrontDtoSchema = z.object({
  userId: z.string(),
  slug: z.string(),
  storefrontName: z.string(),
  description: z.string().nullable(),
  verificationStatus: StorefrontVerificationStatusSchema,
  storefront: SellerStorefrontSchema,
  socialLinks: z
    .record(z.string(), z.string())
    .nullable()
    .optional(),
  products: z.array(StorefrontProductDtoSchema),
});
export type StorefrontDto = z.infer<typeof StorefrontDtoSchema>;

export type StorefrontResponse = { ok: true; data: { storefront: StorefrontDto } };

// ─── Listing reports (U24) ───────────────────────────────────────────────────

export const LISTING_REPORT_REASONS = [
  "counterfeit",
  "offensive",
  "prohibited",
  "pricing",
  "other",
] as const;
export const ListingReportReasonSchema = z.enum(LISTING_REPORT_REASONS);
export type ListingReportReason = z.infer<typeof ListingReportReasonSchema>;

export const ListingReportInputSchema = z.object({
  reason: ListingReportReasonSchema,
  details: z.string().max(1000).optional(),
});
export type ListingReportInput = z.infer<typeof ListingReportInputSchema>;
