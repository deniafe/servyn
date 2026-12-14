import { describe, expect, it } from "vitest";
import {
  ListingReportInputSchema,
  SellerStorefrontSchema,
  StorefrontDtoSchema,
  StorefrontUpdateInputSchema,
} from "./storefront";

describe("SellerStorefrontSchema", () => {
  it("fills defaults from an empty object", () => {
    const parsed = SellerStorefrontSchema.parse({});
    expect(parsed.bannerImages).toEqual([]);
    expect(parsed.returnsPolicy).toBeNull();
    expect(parsed.deliveryNote).toBeNull();
    expect(parsed.dispatchDays).toBeNull();
  });
  it("accepts a fully populated storefront", () => {
    const parsed = SellerStorefrontSchema.parse({
      bannerImages: [{ url: "https://cdn.example.com/banner.jpg", alt: "Storefront banner" }],
      returnsPolicy: "Returns accepted within 14 days of delivery.",
      deliveryNote: "Ships UK-wide from Manchester.",
      dispatchDays: 3,
    });
    expect(parsed.dispatchDays).toBe(3);
    expect(parsed.bannerImages).toHaveLength(1);
  });
  it("rejects dispatch days outside 1-10", () => {
    expect(SellerStorefrontSchema.safeParse({ dispatchDays: 11 }).success).toBe(false);
    expect(SellerStorefrontSchema.safeParse({ dispatchDays: 0 }).success).toBe(false);
  });
  it("rejects more than 6 banner images", () => {
    const banners = Array.from({ length: 7 }, (_, i) => ({
      url: `https://cdn.example.com/b-${i}.jpg`,
    }));
    expect(SellerStorefrontSchema.safeParse({ bannerImages: banners }).success).toBe(false);
  });
});

describe("StorefrontUpdateInputSchema", () => {
  it("accepts a storefront-only patch", () => {
    expect(
      StorefrontUpdateInputSchema.safeParse({
        storefront: { bannerImages: [], returnsPolicy: null, deliveryNote: null, dispatchDays: 2 },
      }).success,
    ).toBe(true);
  });
  it("accepts businessName and description patches", () => {
    expect(
      StorefrontUpdateInputSchema.safeParse({ businessName: "Nana's Naturals", description: null })
        .success,
    ).toBe(true);
  });
  it("rejects a businessName that is too short", () => {
    expect(StorefrontUpdateInputSchema.safeParse({ businessName: "N" }).success).toBe(false);
  });
});

describe("StorefrontDtoSchema", () => {
  it("accepts a storefront with products", () => {
    const dto = {
      userId: "usr_01",
      slug: "nanas-naturals",
      storefrontName: "Nana's Naturals",
      description: "Small-batch Ghanaian pantry staples.",
      verificationStatus: "unverified" as const,
      storefront: SellerStorefrontSchema.parse({}),
      socialLinks: null,
      products: [
        {
          id: "prd_01",
          categoryId: "cat_01",
          categorySlug: "food-pantry",
          slug: "raw-shea-butter-def456",
          title: "Raw Shea Butter",
          description: null,
          priceMinor: 1400,
          stock: 12,
          bulkOptions: [{ minQty: 8, priceMinor: 1050 }],
          images: [],
          listingStatus: "active" as const,
        },
      ],
    };
    expect(StorefrontDtoSchema.safeParse(dto).success).toBe(true);
  });
});

describe("ListingReportInputSchema", () => {
  it("accepts a reason with optional details", () => {
    expect(
      ListingReportInputSchema.safeParse({ reason: "counterfeit", details: "Photos don't match." })
        .success,
    ).toBe(true);
  });
  it("rejects an unknown reason", () => {
    expect(ListingReportInputSchema.safeParse({ reason: "spam" }).success).toBe(false);
  });
});
