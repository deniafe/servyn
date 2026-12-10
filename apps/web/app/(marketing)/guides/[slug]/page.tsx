import { notFound } from "next/navigation";
import type { Metadata } from "next";
import Link from "next/link";
import { Clock, ArrowLeft, ArrowRight } from "lucide-react";
import { SiteHeader } from "@/components/home/SiteHeader";
import { SiteFooter } from "@/components/home/SiteFooter";
import { JsonLdScript } from "@/components/seo/JsonLdScript";
import { buildArticleSchema, buildBreadcrumbSchema } from "@/lib/seo/json-ld";
import { buildMetadata, SITE_URL } from "@/lib/seo/metadata";
import { extractHeadings, getAllGuides, getGuide } from "@/lib/guides";

export async function generateStaticParams() {
  const guides = getAllGuides();
  return guides.map((g) => ({ slug: g.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const guide = getGuide(slug);
  if (!guide) return { title: "Not Found — Servyn" };

  return buildMetadata({
    title: `${guide.frontmatter.title} — Servyn Guides`,
    description: guide.frontmatter.description,
    canonical: `${SITE_URL}/guides/${slug}`,
    ogType: "article",
    publishedTime: guide.frontmatter.publishedAt,
  });
}

export default async function GuidePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const guide = getGuide(slug);
  if (!guide) notFound();

  const allGuides = getAllGuides();
  const relatedGuides = allGuides.filter((g) => g.slug !== slug).slice(0, 2);
  const headings = extractHeadings(guide.content);

  // Dynamically import the MDX file from repo-root content/guides/
  let MDXContent: React.ComponentType | null = null;
  try {
    const mod = (await import(`../../../../../../content/guides/${slug}.mdx`)) as {
      default: React.ComponentType;
    };
    MDXContent = mod.default;
  } catch {
    notFound();
  }

  const articleSchema = buildArticleSchema({
    headline: guide.frontmatter.title,
    description: guide.frontmatter.description,
    url: `${SITE_URL}/guides/${slug}`,
    datePublished: guide.frontmatter.publishedAt,
    publisherName: "Servyn Ltd",
    publisherUrl: SITE_URL,
  });

  const breadcrumbs = buildBreadcrumbSchema([
    { name: "Home", url: SITE_URL },
    { name: "Guides", url: `${SITE_URL}/guides` },
    { name: guide.frontmatter.title, url: `${SITE_URL}/guides/${slug}` },
  ]);

  return (
    <div className="flex min-h-screen flex-col bg-cream text-ink">
      <SiteHeader />
      <JsonLdScript schema={[breadcrumbs, articleSchema]} />

      <main className="flex-1 pt-[var(--sv-hdr-h)]">
        {/* Article header */}
        <section className="relative overflow-hidden bg-leaf-900 py-12 text-cream">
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
              <Link href="/" className="hover:text-cream transition-colors">
                Home
              </Link>
              <span aria-hidden="true">/</span>
              <Link href="/guides" className="hover:text-cream transition-colors">
                Guides
              </Link>
              <span aria-hidden="true">/</span>
              <span className="text-cream-75 line-clamp-1">{guide.frontmatter.title}</span>
            </nav>
            <div className="flex items-center gap-3 text-[12px] text-cream-60">
              <Clock className="size-3.5" strokeWidth={1.5} aria-hidden="true" />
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
            <h1 className="mt-4 max-w-[22ch] font-serif text-[clamp(1.8rem,3.5vw,2.6rem)] font-semibold leading-[1.1] tracking-[-0.025em] text-cream">
              {guide.frontmatter.title}
            </h1>
            <p className="mt-3 max-w-[56ch] text-[15px] leading-[1.6] text-cream-75">
              {guide.frontmatter.description}
            </p>
          </div>
        </section>

        {/* Article body */}
        <div className="mx-auto w-full max-w-[1240px] px-6 py-12 lg:px-8">
          <div className="lg:grid lg:grid-cols-[1fr_280px] lg:gap-14">
            {/* Prose */}
            <article className="prose">{MDXContent && <MDXContent />}</article>

            {/* Sidebar */}
            <aside className="hidden lg:block">
              <div className="sticky top-[calc(var(--sv-hdr-h)+24px)] space-y-6">
                {headings.length > 0 && (
                  <div className="rounded-lg border border-line bg-surface p-5 shadow-soft">
                    <p className="text-[11.5px] font-bold uppercase tracking-wider text-mut">
                      On this page
                    </p>
                    <nav aria-label="Table of contents" className="mt-3 space-y-2">
                      {headings.map((h) => (
                        <a
                          key={h.id}
                          href={`#${h.id}`}
                          className="block text-[13px] leading-[1.45] text-ink-2 transition-colors hover:text-leaf-800"
                        >
                          {h.text}
                        </a>
                      ))}
                    </nav>
                  </div>
                )}

                <div className="rounded-lg border border-line bg-surface p-5 shadow-soft">
                  <p className="text-[11.5px] font-bold uppercase tracking-wider text-mut">
                    Find a provider
                  </p>
                  <p className="mt-2 text-[13.5px] text-ink-2">
                    Ready to book? Browse verified Afro-Caribbean service providers across
                    Manchester.
                  </p>
                  <Link
                    href="/services"
                    className="mt-4 inline-flex w-full items-center justify-center rounded-full bg-leaf-800 px-4 py-2.5 text-sm font-semibold text-cream hover:bg-leaf-700 transition-colors"
                  >
                    Browse services
                  </Link>
                </div>

                {relatedGuides.length > 0 && (
                  <div className="rounded-lg border border-line bg-surface p-5 shadow-soft">
                    <p className="text-[11.5px] font-bold uppercase tracking-wider text-mut">
                      More guides
                    </p>
                    <div className="mt-3 space-y-3">
                      {relatedGuides.map((g) => (
                        <Link
                          key={g.slug}
                          href={`/guides/${g.slug}`}
                          className="group block text-[13.5px] font-semibold text-leaf-700 hover:text-leaf-900 transition-colors"
                        >
                          {g.frontmatter.title}
                          <ArrowRight
                            className="ml-1 inline size-3.5 transition-transform duration-200 group-hover:translate-x-0.5"
                            strokeWidth={1.75}
                            aria-hidden="true"
                          />
                        </Link>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </aside>
          </div>

          {/* Mobile CTA */}
          <div className="mt-10 flex flex-col items-start gap-4 border-t border-line pt-8 lg:hidden">
            <Link
              href="/services"
              className="inline-flex items-center gap-2 rounded-full bg-leaf-800 px-5 py-2.5 text-sm font-semibold text-cream hover:bg-leaf-700 transition-colors"
            >
              Find a provider →
            </Link>
            <Link
              href="/guides"
              className="inline-flex items-center gap-1.5 text-[13.5px] font-semibold text-leaf-700 hover:text-leaf-900 transition-colors"
            >
              <ArrowLeft className="size-3.5" strokeWidth={1.75} aria-hidden="true" />
              Back to guides
            </Link>
          </div>
        </div>

        {/* Related guides (mobile) */}
        {relatedGuides.length > 0 && (
          <section className="border-t border-line bg-surface lg:hidden">
            <div className="mx-auto w-full max-w-[1240px] px-6 py-10">
              <p className="font-serif text-[1.1rem] font-semibold text-ink">More guides</p>
              <div className="mt-5 grid gap-5 sm:grid-cols-2">
                {relatedGuides.map((g) => (
                  <Link
                    key={g.slug}
                    href={`/guides/${g.slug}`}
                    className="group rounded-lg border border-line bg-cream p-5 shadow-soft hover:border-line-2 hover:shadow-lift transition-all"
                  >
                    <p className="font-semibold text-ink group-hover:text-leaf-800 transition-colors">
                      {g.frontmatter.title}
                    </p>
                    <p className="mt-1.5 text-[12.5px] text-mut">{g.readingTimeMinutes} min read</p>
                  </Link>
                ))}
              </div>
            </div>
          </section>
        )}
      </main>

      <SiteFooter />
    </div>
  );
}
