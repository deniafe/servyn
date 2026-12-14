import { describe, it, expect } from "vitest";
import {
  FavouriteVendorSchema,
  FavouriteListResponseSchema,
  ToggleFavouriteBodySchema,
} from "./favourite";

// ── FavouriteVendorSchema ─────────────────────────────────────────────────────

describe("FavouriteVendorSchema", () => {
  const validItem = {
    favouriteId: "01HFAV000000000000000001",
    vendorId: "01HVEN000000000000000001",
    vendorSlug: "test-vendor",
    businessName: "Test Vendor Ltd",
    ratingAvg: 450,
    ratingCount: 12,
    verificationStatus: "verified",
    savedAt: "2024-01-01T10:00:00.000Z",
    service: {
      serviceId: "01HSVC000000000000000001",
      serviceTitle: "Full Set — Natural Hair",
      startingPriceMinor: 8500,
    },
  };

  it("parses a valid FavouriteVendor object", () => {
    const result = FavouriteVendorSchema.safeParse(validItem);
    expect(result.success).toBe(true);
  });

  it("accepts a null ratingAvg", () => {
    const result = FavouriteVendorSchema.safeParse({ ...validItem, ratingAvg: null });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.ratingAvg).toBeNull();
    }
  });

  it("accepts a null service (vendor with no active service)", () => {
    const result = FavouriteVendorSchema.safeParse({ ...validItem, service: null });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.service).toBeNull();
    }
  });

  it("rejects when businessName is missing", () => {
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { businessName: _bn, ...incomplete } = validItem;
    const result = FavouriteVendorSchema.safeParse(incomplete);
    expect(result.success).toBe(false);
  });

  it("rejects when savedAt is missing", () => {
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { savedAt: _sa, ...incomplete } = validItem;
    const result = FavouriteVendorSchema.safeParse(incomplete);
    expect(result.success).toBe(false);
  });
});

// ── ToggleFavouriteBodySchema ─────────────────────────────────────────────────

describe("ToggleFavouriteBodySchema", () => {
  it("parses a valid vendorId", () => {
    const result = ToggleFavouriteBodySchema.safeParse({ vendorId: "01HVEN000000000000000001" });
    expect(result.success).toBe(true);
  });

  it("rejects an empty string vendorId", () => {
    const result = ToggleFavouriteBodySchema.safeParse({ vendorId: "" });
    expect(result.success).toBe(false);
  });

  it("rejects when vendorId is missing entirely", () => {
    const result = ToggleFavouriteBodySchema.safeParse({});
    expect(result.success).toBe(false);
  });
});

// ── FavouriteListResponseSchema ───────────────────────────────────────────────

describe("FavouriteListResponseSchema", () => {
  it("parses an empty items array", () => {
    const result = FavouriteListResponseSchema.safeParse({ items: [] });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.items).toHaveLength(0);
    }
  });

  it("parses an array with a valid item", () => {
    const item = {
      favouriteId: "01HFAV000000000000000001",
      vendorId: "01HVEN000000000000000001",
      vendorSlug: "test-vendor",
      businessName: "Test Vendor",
      ratingAvg: null,
      ratingCount: 0,
      verificationStatus: "unverified",
      savedAt: "2024-06-15T12:00:00.000Z",
      service: null,
    };
    const result = FavouriteListResponseSchema.safeParse({ items: [item] });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.items).toHaveLength(1);
    }
  });
});
