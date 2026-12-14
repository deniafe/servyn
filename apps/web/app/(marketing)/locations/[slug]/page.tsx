import { cache } from "react";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import Link from "next/link";
import { getDb } from "@servyn/db";
import { createCatalogRepository } from "@servyn/domain-catalog";
import { SiteHeader } from "@/components/home/SiteHeader";
import { SiteFooter } from "@/components/home/SiteFooter";
import { JsonLdScript } from "@/components/seo/JsonLdScript";
import { SeoProviderCard } from "@/components/seo/SeoProviderCard";

const findLocationBySlugCached = cache(async (slug: string) => {
  const repo = createCatalogRepository(getDb());
  return repo.findLocationBySlug(slug);
});
import { buildBreadcrumbSchema, buildItemListSchema } from "@/lib/seo/json-ld";
import { buildMetadata, SITE_URL } from "@/lib/seo/metadata";
import { loadAllProvidersForLocation } from "@/lib/data/category-providers";

export async function generateStaticParams() {
  try {
    const db = getDb();
    const repo = createCatalogRepository(db);
    const locationsList = await repo.listLocations(true);
    const params = locationsList.filter((l) => l.active).map((l) => ({ slug: l.slug }));
    return params.length > 0 ? params : [{ slug: "manchester" }];
  } catch {
    return [{ slug: "manchester" }];
  }
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const loc = await findLocationBySlugCached(slug);
  if (!loc) return { title: "Not Found — Servyn" };

  const providers = await loadAllProvidersForLocation(loc.name, 12);

  return buildMetadata({
    title: `Afro-Caribbean Services in ${loc.name} — Servyn`,
    description: `Find and book verified Afro-Caribbean hair, catering, childcare and event providers in ${loc.name}, Manchester. Protected payment on every booking.`,
    canonical: `${SITE_URL}/locations/${slug}`,
    noindex: providers.length < 2,
  });
}

export default async function LocationHubPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const loc = await findLocationBySlugCached(slug);
  if (!loc) notFound();

  const providers = await loadAllProvidersForLocation(loc.name, 12);

  // Category breakdown: show up to 4 categories represented by these providers
  const categoryCounts = new Map<string, { label: string; count: number; slug: string }>();
  for (const p of providers) {
    const existing = categoryCounts.get(p.categorySlug);
    if (existing) {
      existing.count++;
    } else {
      categoryCounts.set(p.categorySlug, {
        label: p.categoryLabel,
        count: 1,
        slug: p.categorySlug,
      });
    }
  }
  const topCategories = [...categoryCounts.values()].sort((a, b) => b.count - a.count).slice(0, 4);

  const breadcrumbs = buildBreadcrumbSchema([
    { name: "Home", url: SITE_URL },
    { name: "Locations", url: `${SITE_URL}/services` },
    { name: loc.name, url: `${SITE_URL}/locations/${slug}` },
  ]);

  const schemas: object[] = [breadcrumbs];
  if (providers.length >= 2) {
    schemas.push(
      buildItemListSchema(
        providers.map((p, i) => ({
          name: p.name,
          url: `${SITE_URL}/services/${p.id}`,
          position: i + 1,
        })),
      ),
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-cream text-ink">
      <SiteHeader />
      <JsonLdScript schema={schemas} />

      <main className="flex-1 pt-[var(--sv-hdr-h)]">
        {/* Hero */}
        <section className="relative overflow-hidden bg-leaf-900 py-14 text-cream">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 opacity-15"
            style={{ background: "var(--sv-diamond-pattern)" }}
          />
          <div className="relative mx-auto w-full max-w-[1240px] px-6 lg:px-8">
            <p className="inline-flex items-center gap-2 text-[11px] font-bold tracking-[0.14em] uppercase text-gold-300">
              <span aria-hidden="true" className="inline-block h-[1.5px] w-6 bg-gold-400" />
              Greater Manchester
            </p>
            <h1 className="mt-3 font-serif text-[clamp(2rem,4vw,2.75rem)] font-semibold leading-[1.1] tracking-[-0.02em] text-cream">
              {loc.name} — Afro-Caribbean Services
            </h1>
            <p className="mt-3 max-w-[52ch] text-[15px] leading-[1.6] text-cream-75">
              Discover verified Afro-Caribbean service providers{" "}
              {loc.name.toLowerCase() === "manchester"
                ? "across Manchester"
                : `across ${loc.name}, Manchester`}
              . Hair, catering, childcare, events and more — with protected payment on every booking.
            </p>
          </div>
        </section>

        {/* Category pills */}
        {topCategories.length > 0 && (
          <section className="border-b border-line bg-surface">
            <div className="mx-auto w-full max-w-[1240px] px-6 py-5 lg:px-8">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[12px] font-semibold text-mut">Browse by category:</span>
                {topCategories.map((cat) => (
                  <Link
                    key={cat.slug}
                    href={`/services/${cat.slug}/${slug}`}
                    className="rounded-full border border-line-2 bg-cream px-4 py-1.5 text-[13px] font-semibold text-ink hover:border-leaf-400 hover:bg-leaf-50 transition-colors"
                  >
                    {cat.label}
                  </Link>
                ))}
              </div>
            </div>
          </section>
        )}

        {/* Providers */}
        <section className="mx-auto w-full max-w-[1240px] px-6 py-12 lg:px-8">
          {providers.length > 0 ? (
            <>
              <div className="mb-6 flex items-center justify-between flex-wrap gap-3">
                <h2 className="font-serif text-[clamp(1.4rem,2.5vw,1.8rem)] font-semibold text-ink">
                  Providers in {loc.name}
                </h2>
                <Link
                  href="/services"
                  className="text-[13.5px] font-semibold text-leaf-700 hover:text-leaf-900 transition-colors"
                >
                  All Manchester services →
                </Link>
              </div>
              <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                {providers.map((provider) => (
                  <SeoProviderCard
                    key={provider.id}
                    provider={provider}
                    subtitle={provider.categoryLabel}
                  />
                ))}
              </div>
            </>
          ) : (
            <div className="rounded-lg border border-line bg-surface p-10 text-center">
              <p className="font-serif text-[1.1rem] font-semibold text-ink">
                No providers in {loc.name} yet
              </p>
              <p className="mt-2 text-[14px] text-mut">
                <Link
                  href="/services"
                  className="font-semibold text-leaf-700 hover:text-leaf-900 underline underline-offset-2"
                >
                  Browse all Manchester providers
                </Link>{" "}
                or{" "}
                <Link
                  href="/list-with-us"
                  className="font-semibold text-leaf-700 hover:text-leaf-900 underline underline-offset-2"
                >
                  list your business
                </Link>
                .
              </p>
            </div>
          )}
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
