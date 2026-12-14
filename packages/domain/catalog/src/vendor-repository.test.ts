import { describe, expect, it } from "vitest";
import { asLocationId } from "@servyn/core";
import type { ServiceRow } from "@servyn/db";
import { findClosestArea } from "./locations";
import type { Location } from "./repository";
import { ServiceAddOnsSchema, VendorGallerySchema, VendorSocialLinksSchema } from "./schema";
import { mapVendorProfile, mapVendorService } from "./vendor-repository";

describe("U07 catalog schemas", () => {
  it("validates VendorGallerySchema up to 4 images and allows null", () => {
    expect(VendorGallerySchema.parse(null)).toBeNull();
    expect(VendorGallerySchema.parse(["data:image/png;base64,abc"])).toEqual([
      "data:image/png;base64,abc",
    ]);
    expect(() => VendorGallerySchema.parse(["1", "2", "3", "4", "5"])).toThrow();
  });

  it("validates VendorSocialLinksSchema URLs and allows null", () => {
    expect(VendorSocialLinksSchema.parse(null)).toBeNull();
    expect(
      VendorSocialLinksSchema.parse({
        instagram: "https://instagram.com/servyn",
        website: "https://servyn.uk",
      }),
    ).toEqual({
      instagram: "https://instagram.com/servyn",
      website: "https://servyn.uk",
    });
    expect(() => VendorSocialLinksSchema.parse({ instagram: "not-a-url" })).toThrow();
  });

  it("validates ServiceAddOnsSchema with integer pence prices", () => {
    expect(ServiceAddOnsSchema.parse(null)).toBeNull();
    const parsed = ServiceAddOnsSchema.parse([
      {
        id: "addon-1",
        name: "Wash & blow-dry",
        description: "Pre-braid wash",
        priceMinor: 1500,
        optional: true,
      },
    ]);
    expect(parsed).toHaveLength(1);
    expect(parsed?.[0]?.priceMinor).toBe(1500);
    expect(() =>
      ServiceAddOnsSchema.parse([{ id: "a", name: "Bad", priceMinor: -100, optional: true }]),
    ).toThrow();
  });
});

describe("mapVendorProfile & mapVendorService", () => {
  it("maps VendorProfileRow and divides ratingAvg by 100", () => {
    const now = new Date("2026-12-01T10:00:00Z");
    const row = {
      id: "01J00000000000000000000001",
      userId: "01J00000000000000000000002",
      businessName: "Amara Hair & Beauty",
      slug: "amara-hair-beauty",
      description: "Braids and natural hair care",
      lat: 53.4631,
      lng: -2.2499,
      stripeAccountId: "acct_123",
      connectChargesEnabled: false,
      connectPayoutsEnabled: false,
      connectDetailsSubmitted: false,
      isSeller: false,
      verificationStatus: "verified" as const,
      ratingAvg: 485,
      ratingCount: 24,
      galleryImages: ["data:image/jpeg;base64,xyz"],
      socialLinks: { instagram: "https://instagram.com/amara" },
      policiesText: "48h cancellation notice.",
      bookingModel: "instant" as const,
      categoryId: "cat_seed_01",
      safeguardingPolicyAcceptedAt: null,
      createdAt: now,
      updatedAt: now,
    };

    const mapped = mapVendorProfile(row);
    expect(mapped.ratingAvg).toBe(4.85);
    expect(mapped.bookingModel).toBe("instant");
    expect(mapped.serviceAreaCenter).toEqual({ lat: 53.4631, lng: -2.2499 });
    expect(mapped.galleryImages).toEqual(["data:image/jpeg;base64,xyz"]);
    expect(mapped.socialLinks?.instagram).toBe("https://instagram.com/amara");
  });

  it("findClosestArea resolves the nearest active area from serviceAreaCenter", () => {
    const locations: Location[] = [
      {
        id: asLocationId("1"),
        slug: "manchester",
        name: "Manchester",
        kind: "city",
        parentSlug: null,
        center: { lat: 53.4808, lng: -2.2426 },
        active: true,
        sortOrder: 0,
      },
      {
        id: asLocationId("2"),
        slug: "hulme",
        name: "Hulme",
        kind: "area",
        parentSlug: "manchester",
        center: { lat: 53.4631, lng: -2.2499 },
        active: true,
        sortOrder: 1,
      },
      {
        id: asLocationId("3"),
        slug: "chorlton",
        name: "Chorlton",
        kind: "area",
        parentSlug: "manchester",
        center: { lat: 53.4408, lng: -2.2738 },
        active: true,
        sortOrder: 2,
      },
    ];

    expect(findClosestArea(locations, { lat: 53.4631, lng: -2.2499 })?.slug).toBe("hulme");
    expect(findClosestArea(locations, { lat: 53.441, lng: -2.274 })?.slug).toBe("chorlton");
    expect(findClosestArea(locations, null)).toBeNull();
  });

  it("maps ServiceRow with addOns, depositMinor, and Money", () => {
    const now = new Date("2026-12-01T10:00:00Z");
    const row: ServiceRow = {
      id: "01J00000000000000000000003",
      vendorId: "01J00000000000000000000001",
      categoryId: "cat_seed_01",
      slug: "knotless-braids-abc123",
      title: "Medium Knotless Braids",
      description: "Includes braiding hair",
      durationMinutes: 180,
      priceMinor: 9500,
      images: null,
      serviceArea: null,
      bookingModel: "request",
      listingStatus: "active",
      addOns: [{ id: "ext-1", name: "Boho curls", priceMinor: 2000, optional: true }],
      depositMinor: 2500,
      searchVector: null,
      leadTimeMinutes: 0,
      bufferMinutes: 0,
      createdAt: now,
      updatedAt: now,
    };
    const mapped = mapVendorService(row);
    expect(mapped.price.amountMinor).toBe(9500);
    expect(mapped.price.currency).toBe("GBP");
    expect(mapped.depositMinor).toBe(2500);
    expect(mapped.addOns).toHaveLength(1);
    expect(mapped.addOns?.[0]?.name).toBe("Boho curls");
  });
});
