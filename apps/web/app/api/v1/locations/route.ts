import { NextResponse } from "next/server";
import { getDb } from "@servyn/db";
import { createCatalogRepository, createCatalogService } from "@servyn/domain-catalog";
import { createApiLogger, enforceRateLimit } from "@/lib/api-guard";

const logger = createApiLogger("api.locations");

const CACHE_HEADERS = {
  "Cache-Control": "public, s-maxage=300, stale-while-revalidate=3600",
} as const;

export async function GET(request: Request): Promise<NextResponse> {
  const ip =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    request.headers.get("x-real-ip") ??
    "anonymous";
  const rateLimited = await enforceRateLimit("api", ip);
  if (rateLimited) return rateLimited;

  try {
    const { searchParams } = new URL(request.url);
    const q = searchParams.get("q")?.trim().toLowerCase() ?? "";
    const service = createCatalogService(createCatalogRepository(getDb()));
    const allLocations = await service.listLocations(true);
    const locations = q
      ? allLocations
          .filter(
            (loc) =>
              loc.name.toLowerCase().includes(q) ||
              loc.slug.toLowerCase().includes(q) ||
              (loc.parentSlug?.toLowerCase().includes(q) ?? false),
          )
          .slice(0, 10)
      : allLocations;
    return NextResponse.json({ ok: true, data: { locations } }, { headers: CACHE_HEADERS });
  } catch (error) {
    logger.error("locations read failed", {
      error: error instanceof Error ? error.message : "unknown",
    });
    return NextResponse.json(
      { ok: false, error: { code: "INTERNAL_ERROR", message: "Could not load locations." } },
      { status: 500 },
    );
  }
}
