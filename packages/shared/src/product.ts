import { z } from "zod";

// ─── Bulk pricing tiers ───────────────────────────────────────────────────────

export const BulkTierSchema = z.object({
  minQty: z.number().int().positive(),
  priceMinor: z.number().int().nonnegative(), // pence
  label: z.string().max(60).optional(), // e.g. "Wholesale (10+)"
});
export type BulkTier = z.infer<typeof BulkTierSchema>;

/** Up to 5 bulk pricing tiers — stored as `bulk_options jsonb` on products. */
export const ProductBulkOptionsSchema = z.array(BulkTierSchema).max(5);
export type ProductBulkOptions = z.infer<typeof ProductBulkOptionsSchema>;

// ─── Product images ───────────────────────────────────────────────────────────

/** Each image entry holds an HTTPS URL and optional alt text. */
export const ProductImageEntrySchema = z.object({
  url: z
    .string()
    .url()
    .refine((u) => u.startsWith("https://"), {
      message: "Image URL must use https://",
    }),
  alt: z.string().max(200).optional(),
});
export type ProductImageEntry = z.infer<typeof ProductImageEntrySchema>;

export const ProductImagesSchema = z.array(ProductImageEntrySchema).max(10);
export type ProductImages = z.infer<typeof ProductImagesSchema>;

// ─── Listing status ───────────────────────────────────────────────────────────

export const PRODUCT_LISTING_STATUSES = ["draft", "active", "paused", "deleted", "flagged", "edit_requested"] as const;
export const ProductListingStatusSchema = z.enum(PRODUCT_LISTING_STATUSES);
export type ProductListingStatus = z.infer<typeof ProductListingStatusSchema>;

// ─── API DTO ──────────────────────────────────────────────────────────────────

export const ProductDtoSchema = z.object({
  id: z.string(),
  sellerId: z.string(),
  categoryId: z.string(),
  slug: z.string(),
  title: z.string(),
  description: z.string().nullable(),
  priceMinor: z.number().int(), // pence
  stock: z.number().int().nonnegative(),
  bulkOptions: ProductBulkOptionsSchema.nullable(),
  images: ProductImagesSchema,
  listingStatus: ProductListingStatusSchema,
  createdAt: z.string(), // ISO 8601
  updatedAt: z.string(), // ISO 8601
});
export type ProductDto = z.infer<typeof ProductDtoSchema>;

// ─── Create / Update inputs ───────────────────────────────────────────────────

export const CreateProductInputSchema = z.object({
  categoryId: z.string().min(1),
  title: z.string().min(2).max(120),
  description: z.string().max(2000).optional(),
  priceMinor: z.number().int().positive(), // retail price in pence
  stock: z.number().int().nonnegative(),
  bulkOptions: ProductBulkOptionsSchema.optional(),
  images: ProductImagesSchema.optional(),
});
export type CreateProductInput = z.infer<typeof CreateProductInputSchema>;

/** All fields optional for PATCH; description and bulkOptions accept null to clear. */
export const UpdateProductInputSchema = CreateProductInputSchema.partial().extend({
  description: z.string().max(2000).nullable().optional(),
  bulkOptions: ProductBulkOptionsSchema.nullable().optional(),
});
export type UpdateProductInput = z.infer<typeof UpdateProductInputSchema>;

// ─── API response shapes ──────────────────────────────────────────────────────

export type ProductListResponse = { ok: true; data: { products: ProductDto[]; total: number } };
export type ProductResponse = { ok: true; data: { product: ProductDto } };
// ─── U24: product detail + storefront-facing extensions ──────────────────────
export const ProductSellerSummarySchema = z.object({
  userId: z.string(),
  slug: z.string(),
  storefrontName: z.string(),
});
export type ProductSellerSummary = z.infer<typeof ProductSellerSummarySchema>;
export const ProductDetailDtoSchema = ProductDtoSchema.extend({
  categorySlug: z.string(),
  categoryName: z.string(),
  seller: ProductSellerSummarySchema.nullable(),
});
export type ProductDetailDto = z.infer<typeof ProductDetailDtoSchema>;
export type ProductDetailResponse = { ok: true; data: { product: ProductDetailDto } };
export const BulkEnquirySubmitSchema = z.object({
  qty: z.number().int().positive().max(1000),
  message: z.string().trim().min(10).max(1000),
  contactNote: z.string().max(200).optional(),
});
export type BulkEnquirySubmit = z.infer<typeof BulkEnquirySubmitSchema>;
export type BulkEnquiryResponse = { ok: true; data: { enquiryId: string } };
export const StockAlertInputSchema = z.object({
  email: z.string().email().max(200),
});
export type StockAlertInput = z.infer<typeof StockAlertInputSchema>;
export type StockAlertResponse = { ok: true; data: { registered: true } };
export const DeliveryEstimateResponseSchema = z.object({
  resolvable: z.boolean(),
  dispatchDays: z.number().int().nullable(),
  deliveryNote: z.string().nullable(),
});
export type DeliveryEstimateResponse = z.infer<typeof DeliveryEstimateResponseSchema>;
export const ProductImageUploadRequestSchema = z.object({
  purpose: z.enum(["product", "storefront"]),
  contentType: z.enum(["image/jpeg", "image/png", "image/webp"]),
  fileExt: z.enum(["jpg", "jpeg", "png", "webp"]),
});
export type ProductImageUploadRequest = z.infer<typeof ProductImageUploadRequestSchema>;
export type ProductImageUploadResponse = {
  ok: true;
  data: { uploadUrl: string; publicUrl: string; objectKey: string };
};
