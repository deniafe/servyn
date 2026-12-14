import type { SerializedAppError } from "@servyn/core";
import { z } from "zod";

export type RoleContext = "customer" | "vendor" | "seller" | "admin";
export type ApiError = SerializedAppError;
export type ApiResponse<T> =
  { readonly ok: true; readonly data: T } | { readonly ok: false; readonly error: ApiError };

// ─── Catalog taxonomy DTOs (U06) ──────────────────────────────────────────────
// Shared between the server (domain catalog) and client components
// (listing form, admin taxonomy manager, category index). The catalog
// domain package is `server-only`, so these live here.

export const CATEGORY_KINDS = ["service", "product"] as const;
export const CategoryKindSchema = z.enum(CATEGORY_KINDS);
export type CategoryKind = (typeof CATEGORY_KINDS)[number];

export const TRUST_TIERS = ["standard", "enhanced"] as const;
export const TrustTierSchema = z.enum(TRUST_TIERS);
export type TrustTier = (typeof TRUST_TIERS)[number];

export const CATEGORY_TINTS = [
  "peach",
  "blush",
  "mint",
  "sky",
  "lav",
  "butter",
  "rose",
  "sage",
] as const;
export const CategoryTintSchema = z.enum(CATEGORY_TINTS);
export type CategoryTint = (typeof CATEGORY_TINTS)[number];

export const CATEGORY_ICON_KEYS = [
  "scissors",
  "sparkles",
  "party-popper",
  "palette",
  "armchair",
  "music",
  "utensils",
  "cake",
  "baby",
  "shirt",
  "wrench",
  "heart-handshake",
  "store",
  "shopping-basket",
  "home",
  "chef-hat",
] as const;
export const CategoryIconKeySchema = z.enum(CATEGORY_ICON_KEYS);
export type CategoryIconKey = (typeof CATEGORY_ICON_KEYS)[number];

export const CategoryDtoSchema = z.object({
  id: z.string(),
  parentId: z.string().nullable(),
  slug: z.string(),
  name: z.string(),
  kind: CategoryKindSchema,
  trustTier: TrustTierSchema,
  description: z.string().nullable(),
  tint: CategoryTintSchema.nullable(),
  icon: CategoryIconKeySchema.nullable(),
  sortOrder: z.number().int(),
  active: z.boolean(),
});
export type CategoryDto = z.infer<typeof CategoryDtoSchema>;

export type CategoryNodeDto = CategoryDto & { readonly children: CategoryNodeDto[] };
export const CategoryNodeSchema: z.ZodType<CategoryNodeDto> = CategoryDtoSchema.extend({
  children: z.lazy(() => z.array(CategoryNodeSchema)),
});

export const LOCATION_KINDS = ["city", "area"] as const;
export const LocationKindSchema = z.enum(LOCATION_KINDS);
export type LocationKind = (typeof LOCATION_KINDS)[number];

export const LocationDtoSchema = z.object({
  id: z.string(),
  slug: z.string(),
  name: z.string(),
  kind: LocationKindSchema,
  parentSlug: z.string().nullable(),
  center: z.object({ lat: z.number(), lng: z.number() }),
  active: z.boolean(),
  sortOrder: z.number().int(),
});
export type LocationDto = z.infer<typeof LocationDtoSchema>;

export type CategoriesResponse = ApiResponse<{ categories: CategoryNodeDto[] }>;
export type LocationsResponse = ApiResponse<{ locations: LocationDto[] }>;

// ─── Vendor & Service DTOs (U07) ──────────────────────────────────────────────
// Public-API-safe shapes (no stripeAccountId, coarsened coords).

export const BOOKING_MODELS = ["request", "instant", "quote"] as const;
export const BookingModelDtoSchema = z.enum(BOOKING_MODELS);
export type BookingModelDto = (typeof BOOKING_MODELS)[number];

export const LISTING_STATUSES = ["draft", "active", "paused", "deleted", "flagged", "edit_requested"] as const;
export const ListingStatusDtoSchema = z.enum(LISTING_STATUSES);
export type ListingStatusDto = (typeof LISTING_STATUSES)[number];

export const ServiceAddOnDtoSchema = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string().optional(),
  priceMinor: z.number().int().min(0),
  optional: z.boolean(),
});
export type ServiceAddOnDto = z.infer<typeof ServiceAddOnDtoSchema>;

export const ServiceDtoSchema = z.object({
  id: z.string(),
  vendorId: z.string(),
  categoryId: z.string(),
  slug: z.string(),
  title: z.string(),
  description: z.string().nullable(),
  durationMinutes: z.number().int(),
  priceMinor: z.number().int(), // pence
  bookingModel: BookingModelDtoSchema,
  listingStatus: ListingStatusDtoSchema,
  addOns: z.array(ServiceAddOnDtoSchema).nullable(),
  depositMinor: z.number().int().nullable(),
  images: z
    .array(
      z.object({ key: z.string(), alt: z.string().optional(), order: z.number().int().optional() }),
    )
    .nullable(),
  createdAt: z.string(), // ISO 8601
  updatedAt: z.string(), // ISO 8601
});
export type ServiceDto = z.infer<typeof ServiceDtoSchema>;

export const VendorSocialLinksDtoSchema = z
  .object({
    instagram: z.string().url().optional(),
    twitter: z.string().url().optional(),
    tiktok: z.string().url().optional(),
    website: z.string().url().optional(),
  })
  .nullable();
export type VendorSocialLinksDto = z.infer<typeof VendorSocialLinksDtoSchema>;

export const VendorProfileDtoSchema = z.object({
  id: z.string(),
  businessName: z.string(),
  slug: z.string(),
  description: z.string().nullable(),
  galleryImages: z.array(z.string()).nullable(),
  socialLinks: VendorSocialLinksDtoSchema,
  policiesText: z.string().nullable(),
  bookingModel: BookingModelDtoSchema,
  categoryId: z.string().nullable(),
  isSeller: z.boolean(),
  verificationStatus: z.enum(["unverified", "pending", "verified", "rejected"]),
  ratingAvg: z.number(), // display value (already divided by 100)
  ratingCount: z.number().int(),
  createdAt: z.string(),
  services: z.array(ServiceDtoSchema).optional(),
});
export type VendorProfileDto = z.infer<typeof VendorProfileDtoSchema>;

export type VendorProfileResponse = ApiResponse<{
  vendor: VendorProfileDto;
  services: ServiceDto[];
}>;
export type VendorServicesResponse = ApiResponse<{ services: ServiceDto[] }>;

// ─── Search DTOs (U09) ────────────────────────────────────────────────────────
export * from "./search";

// ─── AI Match DTOs (U10) ──────────────────────────────────────────────────────
export * from "./ai-match";

// ─── Slots DTOs (U11) ────────────────────────────────────────────────────────
export * from "./slots";

// ─── Availability DTOs (U12) ─────────────────────────────────────────────────
export * from "./availability";

// ─── Booking flow DTOs (U13) ─────────────────────────────────────────────────
export * from "./booking";

// ─── Payment & Connect DTOs (U14) ────────────────────────────────────────────
export * from "./payments";

// --- Dispute DTOs (U16) ----------------------------------------------------------------
export * from "./dispute";

// --- Review DTOs (U17) ----------------------------------------------------------------
export * from "./review";
// --- Favourite DTOs (U18) -------------------------------------------------------------
export * from "./favourite";
// --- Notification DTOs (U19) ----------------------------------------------------------
export * from "./notification";
// --- Verification DTOs (U20) ----------------------------------------------------------
export * from "./verification";
// --- Childcare & Safeguarding DTOs (U21) ----------------------------------------------
export * from "./childcare";
// --- Vendor Bookings DTOs (U22) -------------------------------------------------------
export * from "./vendor-bookings";
// --- Product DTOs (U23) ---------------------------------------------------------------
export * from "./product";
// --- Seller storefront DTOs (U24) -----------------------------------------------------
export * from "./storefront";
// --- Order, cart & bulk enquiry DTOs (U25) --------------------------------------------
export * from "./order";

// --- Reporting & Blocking DTOs (U32) --------------------------------------------------
export * from "./reporting";

// --- Admin RBAC (U35) -----------------------------------------------------------------
export * from "./admin-rbac";
