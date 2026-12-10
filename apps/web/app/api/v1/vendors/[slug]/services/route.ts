import { NextResponse } from "next/server";
import { getDb } from "@servyn/db";
import { createVendorRepository } from "@servyn/domain-catalog";
import { createApiLogger, enforceRateLimit } from "@/lib/api-guard";
import type { ServiceDto } from "@servyn/shared";

const logger = createApiLogger("api.vendors.slug.services");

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
      { ok: true, data: { services: serviceDtos } },
      { headers: CACHE_HEADERS },
    );
  } catch (error) {
    logger.error("vendor services read failed", {
      slug,
      error: error instanceof Error ? error.message : "unknown",
    });
    return NextResponse.json(
      { ok: false, error: { code: "INTERNAL_ERROR", message: "Could not load vendor services." } },
      { status: 500 },
    );
  }
}
