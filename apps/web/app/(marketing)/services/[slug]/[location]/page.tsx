import { cache } from "react";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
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
import { getCategoryTree } from "@/lib/data/taxonomy";
import { loadAllProvidersForCategory } from "@/lib/data/category-providers";
import type { ServiceProvider } from "@/lib/data/services";

export async function generateStaticParams() {
  try {
    const db = getDb();
    const repo = createCatalogRepository(db);
    const [tree, locationsList] = await Promise.all([
      getCategoryTree("service"),
      repo.listLocations(true),
    ]);
    const activeCategories = tree.filter((n) => n.active);
    const activeLocations = locationsList.filter((l) => l.active && l.kind === "area");
    const pairs: Array<{ slug: string; location: string }> = [];
    for (const cat of activeCategories) {
      for (const loc of activeLocations) {
        pairs.push({ slug: cat.slug, location: loc.slug });
        if (pairs.length >= 200) break;
      }
      if (pairs.length >= 200) break;
    }
    return pairs.length > 0 ? pairs : [{ slug: "hair-beauty", location: "manchester" }];
  } catch {
    return [{ slug: "hair-beauty", location: "manchester" }];
  }
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string; location: string }>;
}): Promise<Metadata> {
  const { slug: categorySlug, location: locationSlug } = await params;
  const [tree, loc] = await Promise.all([
    getCategoryTree("service"),
    findLocationBySlugCached(locationSlug),
  ]);
  const categoryNode = tree.find((n) => n.slug === categorySlug && n.active);
  if (!categoryNode || !loc) return { title: "Not Found — Servyn" };

  const providers = await loadCategoryLocationProviders(categorySlug, loc.name);

  const areaLabel =
    loc.name.toLowerCase() === "manchester" ? "Manchester" : `${loc.name}, Manchester`;

  return buildMetadata({
    title: `${categoryNode.name} in ${areaLabel} — Servyn`,
    description: `Book verified ${categoryNode.name} providers in ${areaLabel}. Browse profiles, compare prices, and book with protected payment.`,
    canonical: `${SITE_URL}/services/${categorySlug}/${locationSlug}`,
    noindex: providers.length < 2,
  });
}

async function loadCategoryLocationProviders(
  categorySlug: string,
  locationName: string,
): Promise<ServiceProvider[]> {
  const all = await loadAllProvidersForCategory(categorySlug, 24);
  const locationNameLower = locationName.toLowerCase();
  return all
    .filter(
      (p) =>
        p.area.toLowerCase() === locationNameLower ||
        p.serviceRadiusLabel?.toLowerCase().includes(locationNameLower),
    )
    .slice(0, 8);
}

export default async function CategoryLocationPage({
  params,
}: {
  params: Promise<{ slug: string; location: string }>;
}) {
  const { slug: categorySlug, location: locationSlug } = await params;

  const [tree, loc] = await Promise.all([
    getCategoryTree("service"),
    findLocationBySlugCached(locationSlug),
  ]);

  const categoryNode = tree.find((n) => n.slug === categorySlug && n.active);
  if (!categoryNode || !loc) notFound();

  const providers = await loadCategoryLocationProviders(categorySlug, loc.name);

  const breadcrumbs = buildBreadcrumbSchema([
    { name: "Home", url: SITE_URL },
    { name: "Services", url: `${SITE_URL}/services` },
    { name: categoryNode.name, url: `${SITE_URL}/services/${categorySlug}` },
    { name: loc.name, url: `${SITE_URL}/services/${categorySlug}/${locationSlug}` },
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
            <nav
              aria-label="Breadcrumb"
              className="mb-4 flex flex-wrap items-center gap-2 text-[12px] text-cream-60"
            >
              <Link href="/" className="transition-colors hover:text-cream">
                Home
              </Link>
              <span aria-hidden="true">/</span>
              <Link href="/services" className="transition-colors hover:text-cream">
                Services
              </Link>
              <span aria-hidden="true">/</span>
              <Link
                href={`/services/${categorySlug}`}
                className="transition-colors hover:text-cream"
              >
                {categoryNode.name}
              </Link>
              <span aria-hidden="true">/</span>
              <span className="text-cream-75">{loc.name}</span>
            </nav>

            <p className="inline-flex items-center gap-2 text-[11px] font-bold tracking-[0.14em] uppercase text-gold-300">
              <span aria-hidden="true" className="inline-block h-[1.5px] w-6 bg-gold-400" />
              {loc.name.toLowerCase() === "manchester" ? "Manchester" : `${loc.name}, Manchester`}
            </p>
            <h1 className="mt-3 font-serif text-[clamp(2rem,4vw,2.75rem)] font-semibold leading-[1.1] tracking-[-0.02em] text-cream">
              {categoryNode.name} in {loc.name}
            </h1>
            <p className="mt-3 max-w-[52ch] text-[15px] leading-[1.6] text-cream-75">
              Find verified {categoryNode.name} providers serving {loc.name} and the surrounding
              area. Browse profiles, check availability, and book with protected payment.
            </p>
          </div>
        </section>

        {/* Providers */}
        <section className="mx-auto w-full max-w-[1240px] px-6 py-12 lg:px-8">
          {providers.length > 0 ? (
            <>
              <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
                <p className="text-[14px] text-mut">
                  {providers.length} provider{providers.length !== 1 ? "s" : ""} serving {loc.name}
                </p>
                <Link
                  href={`/services?category=${categorySlug}`}
                  className="group inline-flex items-center gap-1.5 text-[13.5px] font-semibold text-leaf-700 transition-colors hover:text-leaf-900"
                >
                  All {categoryNode.name} providers
                  <ArrowRight
                    className="size-4 transition-transform duration-200 group-hover:translate-x-0.5"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                </Link>
              </div>
              <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-2">
                {providers.map((provider) => (
                  <SeoProviderCard key={provider.id} provider={provider} />
                ))}
              </div>
            </>
          ) : (
            <div className="rounded-lg border border-line bg-surface p-10 text-center">
              <p className="font-serif text-[1.1rem] font-semibold text-ink">
                No {categoryNode.name} providers in {loc.name} yet
              </p>
              <p className="mt-2 text-[14px] text-mut">
                <Link
                  href={`/services/${categorySlug}`}
                  className="font-semibold text-leaf-700 underline underline-offset-2 hover:text-leaf-900"
                >
                  Browse all {categoryNode.name} providers
                </Link>{" "}
                across Manchester, or{" "}
                <Link
                  href="/list-with-us"
                  className="font-semibold text-leaf-700 underline underline-offset-2 hover:text-leaf-900"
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
