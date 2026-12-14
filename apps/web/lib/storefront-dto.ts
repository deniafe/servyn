import "server-only";
import type { StorefrontBundle } from "@servyn/domain-catalog";
import { productRecordToDto } from "@servyn/domain-catalog";
import type { StorefrontDto } from "@servyn/shared";

/**
 * U24: maps a catalog-domain storefront bundle to the public StorefrontDto.
 * `categorySlugById` comes from the caller (routes/pages already load the
 * product taxonomy) so this helper stays a pure mapper with no DB access.
 */
export function toStorefrontDto(
  bundle: StorefrontBundle,
  categorySlugById: ReadonlyMap<string, string>,
): StorefrontDto {
  const { vendor, products } = bundle;
  return {
    userId: vendor.userId,
    slug: vendor.slug,
    storefrontName: vendor.businessName,
    description: vendor.description,
    verificationStatus: vendor.verificationStatus,
    storefront: vendor.sellerStorefront,
    socialLinks: vendor.socialLinks ?? null,
    products: products.map((record) => {
      const dto = productRecordToDto(record);
      return {
        id: dto.id,
        categoryId: dto.categoryId,
        categorySlug: categorySlugById.get(dto.categoryId) ?? "",
        slug: dto.slug,
        title: dto.title,
        description: dto.description,
        priceMinor: dto.priceMinor,
        stock: dto.stock,
        bulkOptions: dto.bulkOptions ?? [],
        images: dto.images,
        listingStatus: dto.listingStatus,
      };
    }),
  };
}
