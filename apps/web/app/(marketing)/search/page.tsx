import { Suspense } from "react";
import type { Metadata } from "next";
import { connection } from "next/server";
import { getDb } from "@servyn/db";
import { createCatalogRepository, searchServices } from "@servyn/domain-catalog";
import { ServiceSearchParamsSchema } from "@servyn/shared";
import { SiteHeader } from "@/components/home/SiteHeader";
import { SiteFooter } from "@/components/home/SiteFooter";
import { SearchPageClient } from "@/components/services/SearchPageClient";
import { ServicesWorkspaceSkeleton } from "@/components/ui/skeleton";
import { buildMetadata, SITE_URL } from "@/lib/seo/metadata";
import { resolvePostcode } from "@/lib/geo/postcodes";
import { getCategoryTree } from "@/lib/data/taxonomy";
import { createApiLogger } from "@/lib/api-guard";

const logger = createApiLogger("search.page");

// Search results pages are never indexed — canonical points to /services
export const metadata: Metadata = buildMetadata({
  title: "Search Results — Servyn",
  description: "Search Afro-Caribbean services and vendors on Servyn.",
  canonical: `${SITE_URL}/services`,
  noindex: true,
});

async function SearchLoader({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await connection();

  const rawParams = Object.fromEntries(
    Object.entries(await searchParams).map(([k, v]) => [k, Array.isArray(v) ? v[0] : (v ?? "")]),
  );

  const parsed = ServiceSearchParamsSchema.safeParse(rawParams);
  const params = parsed.success ? parsed.data : ServiceSearchParamsSchema.parse({});

  // Resolve postcode or area name → geo point for the SSR render
  const db = getDb();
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

  // Load categories for the filter sidebar
  const categoryTree = await getCategoryTree("service");

  let initialResults: Awaited<ReturnType<typeof searchServices>> = {
    results: [],
    total: 0,
  };

  try {
    initialResults = await searchServices(db, params, geoPoint);
  } catch (err) {
    logger.warn("search page SSR search failed; rendering empty state", {
      err: err instanceof Error ? err.message : String(err),
    });
  }

  return (
    <SearchPageClient
      key={JSON.stringify(params)}
      initialResults={initialResults.results}
      initialTotal={initialResults.total}
      initialParams={params}
      categories={categoryTree}
    />
  );
}

export default function SearchPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <div id="top" className="flex min-h-screen flex-col bg-cream text-ink">
      <SiteHeader />
      <main className="flex-1 pt-[var(--sv-hdr-h)]">
        <Suspense fallback={<ServicesWorkspaceSkeleton />}>
          <SearchLoader searchParams={searchParams} />
        </Suspense>
      </main>
      <SiteFooter />
    </div>
  );
}
