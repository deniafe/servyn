import { z } from "zod/v4";

export const ServiceImageSchema = z.object({
  key: z.string(), // R2 public bucket key
  alt: z.string().optional(),
  order: z.number().int().optional(),
});

export const ServiceImagesSchema = z.array(ServiceImageSchema);
export type ServiceImages = z.infer<typeof ServiceImagesSchema>;

export const ProductBulkOptionSchema = z.object({
  minQty: z.number().int().positive(),
  priceMinor: z.number().int().nonnegative(), // pence
  label: z.string().optional(),
});

export const ProductBulkOptionsSchema = z.array(ProductBulkOptionSchema);
export type ProductBulkOptions = z.infer<typeof ProductBulkOptionsSchema>;

export const ProductImagesSchema = z.array(ServiceImageSchema);
export type ProductImages = z.infer<typeof ProductImagesSchema>;

export const CategoryKindSchema = z.enum(["service", "product"]);
export type CategoryKind = z.infer<typeof CategoryKindSchema>;

export const TrustTierSchema = z.enum(["standard", "enhanced"]);
export type TrustTier = z.infer<typeof TrustTierSchema>;

export const ListingStatusSchema = z.enum(["draft", "active", "paused", "deleted"]);
export type ListingStatus = z.infer<typeof ListingStatusSchema>;

export const BookingModelSchema = z.enum(["request", "instant", "quote"]);
export type BookingModel = z.infer<typeof BookingModelSchema>;

// ─── U07: Vendor profile jsonb schemas ────────────────────────────────────────

/** Up to 4 gallery images stored as base64 data URLs (R2 CDN upgrade in U22). */
export const VendorGallerySchema = z.array(z.string().max(500_000)).max(4).nullable().default(null);
export type VendorGallery = z.infer<typeof VendorGallerySchema>;

export const VendorSocialLinksSchema = z
  .object({
    instagram: z.string().url().optional(),
    twitter: z.string().url().optional(),
    tiktok: z.string().url().optional(),
    website: z.string().url().optional(),
  })
  .nullable()
  .default(null);
export type VendorSocialLinks = z.infer<typeof VendorSocialLinksSchema>;

// ─── U07: Service add-ons jsonb schema ────────────────────────────────────────

export const ServiceAddOnSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1).max(60),
  description: z.string().max(200).optional(),
  priceMinor: z.number().int().min(0), // 0 = included, >0 = charged extra
  optional: z.boolean().default(true),
});

export const ServiceAddOnsSchema = z.array(ServiceAddOnSchema).max(10).nullable().default(null);
export type ServiceAddOns = z.infer<typeof ServiceAddOnsSchema>;
export type ServiceAddOn = z.infer<typeof ServiceAddOnSchema>;
