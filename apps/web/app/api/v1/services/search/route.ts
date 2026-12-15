import { type NextRequest, NextResponse } from "next/server";
import { money } from "@servyn/core";
import { getDb } from "@servyn/db";
import { createCatalogRepository, searchServices } from "@servyn/domain-catalog";
import { computeFee } from "@servyn/domain-payments";
import { ServiceSearchParamsSchema } from "@servyn/shared";
import { createApiLogger, enforceRateLimit } from "@/lib/api-guard";
import { getFeeConfig } from "@/lib/fee-config";
import { resolvePostcode } from "@/lib/geo/postcodes";
import { getClientIp } from "@servyn/observability";

const logger = createApiLogger("services.search");

export async function GET(req: NextRequest) {
  // Rate limit: uses the existing "search" bucket (60 req/min per IP)
  const ip = getClientIp(req);
  const rateLimitError = await enforceRateLimit("search", ip);
  if (rateLimitError) return rateLimitError;

  // Parse + validate query params
  const rawParams = Object.fromEntries(req.nextUrl.searchParams.entries());
  const parsed = ServiceSearchParamsSchema.safeParse(rawParams);
  if (!parsed.success) {
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: "INVALID_PARAMS",
          message: "Invalid search parameters",
          issues: parsed.error.issues,
        },
      },
      { status: 400 },
    );
  }
  const params = parsed.data;

  const db = getDb();

  // Resolve location → geo point (postcode first, then active DB location name/slug)
  let geoPoint: { lat: number; lng: number } | null = null;
  if (params.location) {
    geoPoint = await resolvePostcode(params.location);
    if (!geoPoint) {
      const needle = params.location.trim().toLowerCase();
      const allLocations = await createCatalogRepository(db).listLocations(true).catch(() => []);
      const matched = allLocations.find(
        (loc) => loc.name.toLowerCase() === needle || loc.slug.toLowerCase() === needle,
      );
      if (matched) {
        geoPoint = matched.center;
      }
    }
  }

  try {
    const feeConfig = getFeeConfig();
    const { results, total } = await searchServices(db, params, geoPoint);
    const allInResults = results.map((r) => ({
      ...r,
      priceMinor: computeFee(money(r.priceMinor), feeConfig).customerTotal.amountMinor,
    }));
    return NextResponse.json(
      { results: allInResults, total, page: params.page, limit: params.limit },
      {
        headers: {
          // Allow CDN / browser to cache identical search results for a short window
          "Cache-Control": "public, max-age=30, stale-while-revalidate=120",
        },
      },
    );
  } catch (err) {
    logger.error("searchServices failed", {
      err: err instanceof Error ? err.message : String(err),
    });
    return NextResponse.json(
      {
        ok: false,
        error: { code: "SEARCH_UNAVAILABLE", message: "Search is temporarily unavailable" },
      },
      { status: 500 },
    );
  }
}
