import { NextResponse } from "next/server";
import { getDb } from "@servyn/db";
import { createVendorRepository } from "@servyn/domain-catalog";
import { createApiLogger, enforceRateLimit } from "@/lib/api-guard";
import type { ServiceDto, VendorProfileDto } from "@servyn/shared";

const logger = createApiLogger("api.vendors.slug");

const CACHE_HEADERS = {
  "Cache-Control": "public, s-maxage=60, stale-while-revalidate=300",
} as const;

export async function GET(
  request: Request,
  { params }: { params: Promise<{ slug: string }> },
): Promise<NextResponse> {
  const { slug } = await params;

  const ip =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    request.headers.get("x-real-ip") ??
    "anonymous";
  const rateLimited = await enforceRateLimit("api", ip);
  if (rateLimited) return rateLimited;

  try {
    const repo = createVendorRepository(getDb());
    const vendor = await repo.findVendorProfileBySlug(slug);

    if (!vendor) {
      return NextResponse.json(
        { ok: false, error: { code: "NOT_FOUND", message: "Vendor not found." } },
        { status: 404 },
      );
    }

    const rawServices = await repo.findActiveServicesByVendorId(vendor.id as string);

    const vendorDto: VendorProfileDto = {
      id: vendor.id as string,
      businessName: vendor.businessName,
      slug: vendor.slug,
      description: vendor.description,
      galleryImages: vendor.galleryImages,
      socialLinks: vendor.socialLinks,
      policiesText: vendor.policiesText,
      bookingModel: vendor.bookingModel,
      categoryId: vendor.categoryId,
      isSeller: vendor.isSeller,
      verificationStatus: vendor.verificationStatus,
      ratingAvg: vendor.ratingAvg,
      ratingCount: vendor.ratingCount,
      createdAt: vendor.createdAt.toISOString(),
    };

    const serviceDtos: ServiceDto[] = rawServices.map((s) => ({
      id: s.id as string,
      vendorId: s.vendorId as string,
      categoryId: s.categoryId,
      slug: s.slug,
      title: s.title,
      description: s.description,
      durationMinutes: s.durationMinutes,
      priceMinor: s.price.amountMinor,
      bookingModel: s.bookingModel,
      listingStatus: s.listingStatus,
      addOns: s.addOns,
      depositMinor: s.depositMinor,
      images: s.images,
      createdAt: s.createdAt.toISOString(),
      updatedAt: s.updatedAt.toISOString(),
    }));

    return NextResponse.json(
      { ok: true, data: { vendor: vendorDto, services: serviceDtos } },
      { headers: CACHE_HEADERS },
    );
  } catch (error) {
    logger.error("vendor profile read failed", {
      slug,
      error: error instanceof Error ? error.message : "unknown",
    });
    return NextResponse.json(
      { ok: false, error: { code: "INTERNAL_ERROR", message: "Could not load vendor profile." } },
      { status: 500 },
    );
  }
}
