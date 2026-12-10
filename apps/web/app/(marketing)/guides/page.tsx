import type { Metadata } from "next";
import Link from "next/link";
import { Clock, ArrowRight } from "lucide-react";
import { SiteHeader } from "@/components/home/SiteHeader";
import { SiteFooter } from "@/components/home/SiteFooter";
import { JsonLdScript } from "@/components/seo/JsonLdScript";
import { buildBreadcrumbSchema } from "@/lib/seo/json-ld";
import { buildMetadata, SITE_URL } from "@/lib/seo/metadata";
import { getAllGuides } from "@/lib/guides";

export const metadata: Metadata = buildMetadata({
  title: "Guides & Resources — Servyn",
  description:
    "Practical buying guides, vendor resources, and community advice for Manchester's Afro-Caribbean marketplace.",
  canonical: `${SITE_URL}/guides`,
  ogType: "website",
});

export default function GuidesIndexPage() {
  const guides = getAllGuides();
  const breadcrumbs = buildBreadcrumbSchema([
    { name: "Home", url: SITE_URL },
    { name: "Guides", url: `${SITE_URL}/guides` },
  ]);

  return (
    <div className="flex min-h-screen flex-col bg-cream text-ink">
      <SiteHeader />
      <JsonLdScript schema={breadcrumbs} />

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
              Resources
            </p>
            <h1 className="mt-3 font-serif text-[clamp(2rem,4vw,2.75rem)] font-semibold leading-[1.1] tracking-[-0.02em] text-cream">
              Guides &amp; Resources
            </h1>
            <p className="mt-3 max-w-[52ch] text-[15px] leading-[1.6] text-cream-75">
              Advice for customers and vendors across Manchester&apos;s Afro-Caribbean community —
              booking tips, buying guides, and how to make the most of Servyn.
            </p>
          </div>
        </section>

        {/* Guide cards */}
        <section className="mx-auto w-full max-w-[1240px] px-6 py-12 lg:px-8">
          {guides.length > 0 ? (
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {guides.map((guide) => (
                <Link
                  key={guide.slug}
                  href={`/guides/${guide.slug}`}
                  className="group flex flex-col rounded-lg border border-line bg-surface p-6 shadow-soft hover:border-line-2 hover:shadow-lift transition-all"
                >
                  <div className="flex items-center gap-2 text-[11.5px] text-mut">
                    <Clock className="size-3.5 shrink-0" strokeWidth={1.5} aria-hidden="true" />
                    <span>{guide.readingTimeMinutes} min read</span>
                    <span aria-hidden="true">·</span>
                    <time dateTime={guide.frontmatter.publishedAt}>
                      {new Date(guide.frontmatter.publishedAt).toLocaleDateString("en-GB", {
                        day: "numeric",
                        month: "long",
                        year: "numeric",
                      })}
                    </time>
                  </div>
                  <h2 className="mt-3 font-serif text-[1.1rem] font-semibold leading-[1.3] text-ink group-hover:text-leaf-800 transition-colors">
                    {guide.frontmatter.title}
                  </h2>
                  <p className="mt-2 line-clamp-3 flex-1 text-[13.5px] leading-[1.55] text-ink-2">
                    {guide.frontmatter.description}
                  </p>
                  <div className="mt-4 inline-flex items-center gap-1.5 text-[13px] font-semibold text-leaf-700 group-hover:text-leaf-900 transition-colors">
                    Read guide
                    <ArrowRight
                      className="size-3.5 transition-transform duration-200 group-hover:translate-x-0.5"
                      strokeWidth={1.75}
                      aria-hidden="true"
                    />
                  </div>
                </Link>
              ))}
            </div>
          ) : (
            <div className="rounded-lg border border-line bg-surface p-10 text-center">
              <p className="text-[14px] text-mut">Guides coming soon.</p>
            </div>
          )}
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
