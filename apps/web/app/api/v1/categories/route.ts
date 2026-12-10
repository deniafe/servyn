import { NextResponse } from "next/server";
import { getDb } from "@servyn/db";
import { createCatalogRepository, createCatalogService } from "@servyn/domain-catalog";
import { createApiLogger, enforceRateLimit } from "@/lib/api-guard";

const logger = createApiLogger("api.categories");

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

  const url = new URL(request.url);
  const kindParam = url.searchParams.get("kind");
  const kind = kindParam === "service" || kindParam === "product" ? kindParam : undefined;

  try {
    const service = createCatalogService(createCatalogRepository(getDb()));
    const categories = await service.categoryTree(kind, { activeOnly: true });
    return NextResponse.json({ ok: true, data: { categories } }, { headers: CACHE_HEADERS });
  } catch (error) {
    logger.error("categories tree read failed", {
      error: error instanceof Error ? error.message : "unknown",
    });
    return NextResponse.json(
      { ok: false, error: { code: "INTERNAL_ERROR", message: "Could not load categories." } },
      { status: 500 },
    );
  }
}
