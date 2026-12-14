import { describe, expect, it } from "vitest";
import {
  BulkEnquirySubmitSchema,
  BulkTierSchema,
  CreateProductInputSchema,
  ProductBulkOptionsSchema,
  ProductDetailDtoSchema,
  ProductDtoSchema,
  ProductImageUploadRequestSchema,
  ProductImagesSchema,
  StockAlertInputSchema,
  UpdateProductInputSchema,
} from "./product";

describe("BulkTierSchema", () => {
  it("accepts a valid tier", () => {
    const result = BulkTierSchema.safeParse({ minQty: 10, priceMinor: 850, label: "Wholesale" });
    expect(result.success).toBe(true);
  });

  it("rejects zero minQty", () => {
    const result = BulkTierSchema.safeParse({ minQty: 0, priceMinor: 850 });
    expect(result.success).toBe(false);
  });

  it("rejects negative priceMinor", () => {
    const result = BulkTierSchema.safeParse({ minQty: 5, priceMinor: -1 });
    expect(result.success).toBe(false);
  });
});

describe("ProductBulkOptionsSchema", () => {
  it("accepts empty array", () => {
    expect(ProductBulkOptionsSchema.safeParse([]).success).toBe(true);
  });

  it("rejects more than 5 tiers", () => {
    const tiers = Array.from({ length: 6 }, (_, i) => ({ minQty: i + 1, priceMinor: 100 }));
    expect(ProductBulkOptionsSchema.safeParse(tiers).success).toBe(false);
  });
});

describe("ProductImagesSchema", () => {
  it("accepts valid image entries", () => {
    const images = [{ url: "https://cdn.example.com/img.jpg", alt: "Product shot" }];
    expect(ProductImagesSchema.safeParse(images).success).toBe(true);
  });

  it("rejects non-HTTPS URLs", () => {
    const images = [{ url: "http://cdn.example.com/img.jpg" }];
    expect(ProductImagesSchema.safeParse(images).success).toBe(false);
  });

  it("rejects non-URL strings", () => {
    const images = [{ url: "not-a-url" }];
    expect(ProductImagesSchema.safeParse(images).success).toBe(false);
  });

  it("rejects more than 10 images", () => {
    const images = Array.from({ length: 11 }, (_, i) => ({
      url: `https://cdn.example.com/img-${i}.jpg`,
    }));
    expect(ProductImagesSchema.safeParse(images).success).toBe(false);
  });
});

describe("CreateProductInputSchema", () => {
  const validInput = {
    categoryId: "cat_01",
    title: "Aged Plantain Flour 2kg",
    priceMinor: 1200,
    stock: 40,
  };

  it("accepts a minimal valid input", () => {
    expect(CreateProductInputSchema.safeParse(validInput).success).toBe(true);
  });

  it("rejects zero priceMinor", () => {
    expect(CreateProductInputSchema.safeParse({ ...validInput, priceMinor: 0 }).success).toBe(
      false,
    );
  });

  it("rejects title shorter than 2 chars", () => {
    expect(CreateProductInputSchema.safeParse({ ...validInput, title: "A" }).success).toBe(false);
  });

  it("accepts full input with bulk options and images", () => {
    const full = {
      ...validInput,
      description: "Stone-ground in West Africa",
      bulkOptions: [{ minQty: 10, priceMinor: 950, label: "Bulk (10+)" }],
      images: [{ url: "https://cdn.example.com/flour.jpg" }],
    };
    expect(CreateProductInputSchema.safeParse(full).success).toBe(true);
  });
});

describe("UpdateProductInputSchema", () => {
  it("accepts empty object (all optional)", () => {
    expect(UpdateProductInputSchema.safeParse({}).success).toBe(true);
  });

  it("accepts a partial update", () => {
    expect(UpdateProductInputSchema.safeParse({ stock: 55 }).success).toBe(true);
  });

  it("accepts null description and bulkOptions to clear fields", () => {
    expect(
      UpdateProductInputSchema.safeParse({ description: null, bulkOptions: null }).success,
    ).toBe(true);
  });
});

describe("ProductDtoSchema", () => {
  it("accepts a valid product DTO", () => {
    const dto = {
      id: "prd_01",
      sellerId: "usr_01",
      categoryId: "cat_01",
      slug: "aged-plantain-flour-abc123",
      title: "Aged Plantain Flour",
      description: null,
      priceMinor: 1200,
      stock: 40,
      bulkOptions: null,
      images: [],
      listingStatus: "draft" as const,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    expect(ProductDtoSchema.safeParse(dto).success).toBe(true);
  });
});
describe("ProductDetailDtoSchema (U24)", () => {
  const base = {
    id: "prd_01",
    sellerId: "usr_01",
    categoryId: "cat_01",
    slug: "aged-plantain-flour-abc123",
    title: "Aged Plantain Flour",
    description: null,
    priceMinor: 1200,
    stock: 40,
    bulkOptions: null,
    images: [],
    listingStatus: "active" as const,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  it("accepts a detail DTO with category and seller", () => {
    const detail = {
      ...base,
      categorySlug: "food-pantry",
      categoryName: "Food & Pantry",
      seller: { userId: "usr_01", slug: "nanas-naturals", storefrontName: "Nana's Naturals" },
    };
    expect(ProductDetailDtoSchema.safeParse(detail).success).toBe(true);
  });
  it("accepts a null seller summary", () => {
    const detail = { ...base, categorySlug: "food-pantry", categoryName: "Food & Pantry", seller: null };
    expect(ProductDetailDtoSchema.safeParse(detail).success).toBe(true);
  });
  it("rejects a detail DTO missing the category slug", () => {
    const detail = { ...base, categoryName: "Food & Pantry", seller: null };
    expect(ProductDetailDtoSchema.safeParse(detail).success).toBe(false);
  });
});
describe("BulkEnquirySubmitSchema (U24)", () => {
  it("accepts a valid submission", () => {
    expect(
      BulkEnquirySubmitSchema.safeParse({ qty: 25, message: "Needed for a community event." })
        .success,
    ).toBe(true);
  });
  it("rejects qty of zero", () => {
    expect(
      BulkEnquirySubmitSchema.safeParse({ qty: 0, message: "Needed for a community event." })
        .success,
    ).toBe(false);
  });
  it("rejects a message shorter than 10 chars", () => {
    expect(BulkEnquirySubmitSchema.safeParse({ qty: 25, message: "too short" }).success).toBe(
      false,
    );
  });
});
describe("StockAlertInputSchema (U24)", () => {
  it("accepts a valid email", () => {
    expect(StockAlertInputSchema.safeParse({ email: "buyer@example.com" }).success).toBe(true);
  });
  it("rejects a malformed email", () => {
    expect(StockAlertInputSchema.safeParse({ email: "not-an-email" }).success).toBe(false);
  });
});
describe("ProductImageUploadRequestSchema (U24)", () => {
  it("accepts a valid upload request", () => {
    expect(
      ProductImageUploadRequestSchema.safeParse({
        purpose: "product",
        contentType: "image/webp",
        fileExt: "webp",
      }).success,
    ).toBe(true);
  });
  it("rejects an unsupported content type", () => {
    expect(
      ProductImageUploadRequestSchema.safeParse({
        purpose: "product",
        contentType: "image/gif",
        fileExt: "gif",
      }).success,
    ).toBe(false);
  });
  it("rejects an unknown purpose", () => {
    expect(
      ProductImageUploadRequestSchema.safeParse({
        purpose: "avatar",
        contentType: "image/png",
        fileExt: "png",
      }).success,
    ).toBe(false);
  });
});
