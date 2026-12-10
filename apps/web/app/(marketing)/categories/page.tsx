import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { SiteHeader } from "@/components/home/SiteHeader";
import { SiteFooter } from "@/components/home/SiteFooter";
import { CategoryTileGrid } from "@/components/categories/CategoryTileGrid";
import { getCategoryIndex } from "@/lib/data/taxonomy";
import { buildMetadata, SITE_URL } from "@/lib/seo/metadata";

export const metadata: Metadata = buildMetadata({
  title: "Browse all categories — Servyn",
  description:
    "Explore every category on Servyn: Afro-Caribbean services across Manchester — hair, catering, childcare, events and more — plus the African Market for food, fashion, and homeware.",
  canonical: `${SITE_URL}/categories`,
  ogType: "website",
});

export default async function CategoriesPage() {
  const { services, market } = await getCategoryIndex();

  return (
    <div id="top" className="flex min-h-screen flex-col bg-cream text-ink">
      <SiteHeader />

      <main className="flex-1 pt-[var(--sv-hdr-h)]">
        {/* Page hero */}
        <section className="relative overflow-hidden bg-leaf-900 py-14 text-cream">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 opacity-15"
            style={{ background: "var(--sv-diamond-pattern)" }}
          />
          <div className="relative mx-auto w-full max-w-[1240px] px-6 lg:px-8">
            <p className="inline-flex items-center gap-2 text-[11px] font-bold tracking-[0.14em] uppercase text-gold-300">
              <span aria-hidden="true" className="inline-block h-[1.5px] w-6 bg-gold-400" />
              Discover Servyn
            </p>
            <h1 className="mt-3 font-serif text-[clamp(2rem,4vw,2.75rem)] font-semibold leading-[1.1] tracking-[-0.02em] text-cream">
              Browse all categories
            </h1>
            <p className="mt-3 max-w-[52ch] text-[15px] leading-[1.6] text-cream-75">
              Services and products from Manchester&rsquo;s Afro-Caribbean community — explore by
              category to find exactly what you need.
            </p>
          </div>
        </section>

        {/* Services section */}
        <section
          aria-labelledby="services-heading"
          className="mx-auto w-full max-w-[1240px] px-6 py-14 lg:px-8"
        >
          <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="inline-flex items-center gap-2 text-[11px] font-bold tracking-[0.14em] uppercase text-gold-600">
                <span aria-hidden="true" className="inline-block h-[1.5px] w-6 bg-gold-500" />
                Afro-Caribbean services
              </p>
              <h2
                id="services-heading"
                className="mt-2 font-serif text-[clamp(1.5rem,2.5vw,2rem)] font-semibold leading-[1.15] tracking-[-0.02em] text-ink"
              >
                Services
              </h2>
            </div>

            <Link
              href="/services"
              className="group inline-flex items-center gap-1.5 text-[13.5px] font-semibold text-leaf-700 transition-colors hover:text-leaf-900"
            >
              <span>Browse all services</span>
              <ArrowRight
                className="size-4 transition-transform duration-200 group-hover:translate-x-0.5"
                strokeWidth={1.75}
                aria-hidden="true"
              />
            </Link>
          </div>

          {services.length > 0 ? (
            <CategoryTileGrid categories={services} kind="service" showChildren />
          ) : (
            <p className="text-[14px] text-mut">No service categories yet — check back soon.</p>
          )}
        </section>

        {/* African Market section */}
        {market && (
          <section aria-labelledby="market-heading" className="border-t border-line bg-surface">
            <div className="mx-auto w-full max-w-[1240px] px-6 py-14 lg:px-8">
              <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
                <div>
                  <p className="inline-flex items-center gap-2 text-[11px] font-bold tracking-[0.14em] uppercase text-gold-600">
                    <span aria-hidden="true" className="inline-block h-[1.5px] w-6 bg-gold-500" />
                    Shop Afro-Caribbean goods
                  </p>
                  <h2
                    id="market-heading"
                    className="mt-2 font-serif text-[clamp(1.5rem,2.5vw,2rem)] font-semibold leading-[1.15] tracking-[-0.02em] text-ink"
                  >
                    African Market
                  </h2>
                  {market.description && (
                    <p className="mt-2 max-w-[60ch] text-[14px] leading-[1.6] text-ink-2">
                      {market.description}
                    </p>
                  )}
                </div>

                <Link
                  href="/market"
                  className="group inline-flex items-center gap-1.5 text-[13.5px] font-semibold text-leaf-700 transition-colors hover:text-leaf-900"
                >
                  <span>Browse the market</span>
                  <ArrowRight
                    className="size-4 transition-transform duration-200 group-hover:translate-x-0.5"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                </Link>
              </div>

              {market.children.filter((c) => c.active).length > 0 ? (
                <CategoryTileGrid
                  categories={market.children.filter((c) => c.active)}
                  kind="product"
                  showChildren={false}
                />
              ) : (
                <p className="text-[14px] text-mut">No market categories yet — check back soon.</p>
              )}
            </div>
          </section>
        )}
      </main>

      <SiteFooter />
    </div>
  );
}
