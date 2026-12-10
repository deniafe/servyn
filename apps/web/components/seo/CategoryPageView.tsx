import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { SiteHeader } from "@/components/home/SiteHeader";
import { SiteFooter } from "@/components/home/SiteFooter";
import { JsonLdScript } from "@/components/seo/JsonLdScript";
import { SeoProviderCard } from "@/components/seo/SeoProviderCard";
import { buildBreadcrumbSchema, buildItemListSchema } from "@/lib/seo/json-ld";
import { SITE_URL } from "@/lib/seo/metadata";
import type { CategoryNodeDto } from "@/lib/data/taxonomy";
import type { ServiceProvider } from "@/lib/data/services";

function categoryFaqs(categoryName: string): Array<{ question: string; answer: string }> {
  return [
    {
      question: `How do I book a ${categoryName} provider in Manchester?`,
      answer: `Browse verified ${categoryName} providers below, open a profile to see their services and pricing, then click Book to request a slot. Your payment is protected until the service is confirmed complete.`,
    },
    {
      question: `Are ${categoryName} providers on Servyn verified?`,
      answer: `Yes. Every provider on Servyn has had their identity documents checked. You can see exactly what Servyn verified — and what it didn't — on each provider's profile page.`,
    },
    {
      question: `What happens if something goes wrong with my ${categoryName} booking?`,
      answer: `Servyn holds your payment until you confirm the service was completed satisfactorily. If there's a problem, you can open a report from your booking detail page and Servyn will review it.`,
    },
  ];
}

export function CategoryPageView({
  categoryNode,
  providers,
}: {
  categoryNode: CategoryNodeDto;
  providers: ServiceProvider[];
}) {
  const categorySlug = categoryNode.slug;
  const faqs = categoryFaqs(categoryNode.name);

  const breadcrumbs = buildBreadcrumbSchema([
    { name: "Home", url: SITE_URL },
    { name: "Services", url: `${SITE_URL}/services` },
    { name: categoryNode.name, url: `${SITE_URL}/services/${categorySlug}` },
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
              className="mb-4 flex items-center gap-2 text-[12px] text-cream-60"
            >
              <Link href="/" className="transition-colors hover:text-cream">
                Home
              </Link>
              <span aria-hidden="true">/</span>
              <Link href="/services" className="transition-colors hover:text-cream">
                Services
              </Link>
              <span aria-hidden="true">/</span>
              <span className="text-cream-75">{categoryNode.name}</span>
            </nav>

            <p className="inline-flex items-center gap-2 text-[11px] font-bold tracking-[0.14em] uppercase text-gold-300">
              <span aria-hidden="true" className="inline-block h-[1.5px] w-6 bg-gold-400" />
              Afro-Caribbean Services
            </p>
            <h1 className="mt-3 font-serif text-[clamp(2rem,4vw,2.75rem)] font-semibold leading-[1.1] tracking-[-0.02em] text-cream">
              {categoryNode.name} in Manchester
            </h1>
            <p className="mt-3 max-w-[52ch] text-[15px] leading-[1.6] text-cream-75">
              {categoryNode.description ??
                `Discover verified ${categoryNode.name} providers across Greater Manchester — browse profiles, compare starting prices, and book with protected payment.`}
            </p>
          </div>
        </section>

        {/* Providers */}
        <section className="mx-auto w-full max-w-[1240px] px-6 py-12 lg:px-8">
          {providers.length > 0 ? (
            <>
              <div className="mb-6 flex items-center justify-between">
                <p className="text-[14px] text-mut">
                  {providers.length} provider{providers.length !== 1 ? "s" : ""} found
                </p>
                <Link
                  href={`/services?category=${categorySlug}`}
                  className="group inline-flex items-center gap-1.5 text-[13.5px] font-semibold text-leaf-700 transition-colors hover:text-leaf-900"
                >
                  Browse all {categoryNode.name} providers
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
              <div className="mt-8 text-center">
                <Link
                  href={`/services?category=${categorySlug}`}
                  className="inline-flex items-center gap-2 rounded-full bg-leaf-800 px-6 py-3 text-sm font-semibold text-cream transition-colors hover:bg-leaf-700 active:scale-[0.97]"
                >
                  See all {categoryNode.name} providers
                  <ArrowRight className="size-4" strokeWidth={1.75} aria-hidden="true" />
                </Link>
              </div>
            </>
          ) : (
            <div className="rounded-lg border border-line bg-surface p-10 text-center">
              <p className="font-serif text-[1.1rem] font-semibold text-ink">
                Coming soon to Manchester
              </p>
              <p className="mt-2 text-[14px] text-mut">
                We&apos;re onboarding {categoryNode.name} providers now.{" "}
                <Link
                  href="/list-with-us"
                  className="font-semibold text-leaf-700 underline underline-offset-2 hover:text-leaf-900"
                >
                  List your business
                </Link>{" "}
                or{" "}
                <Link
                  href="/services"
                  className="font-semibold text-leaf-700 underline underline-offset-2 hover:text-leaf-900"
                >
                  browse all services
                </Link>
                .
              </p>
            </div>
          )}
        </section>

        {/* FAQ */}
        <section className="border-t border-line bg-surface">
          <div className="mx-auto w-full max-w-[1240px] px-6 py-12 lg:px-8">
            <h2 className="font-serif text-[clamp(1.4rem,2.5vw,1.8rem)] font-semibold text-ink">
              Frequently asked questions
            </h2>
            <dl className="mt-6 divide-y divide-line">
              {faqs.map((faq) => (
                <div key={faq.question} className="py-5">
                  <dt className="font-semibold text-ink">{faq.question}</dt>
                  <dd className="mt-2 text-[14px] leading-[1.6] text-ink-2">{faq.answer}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
