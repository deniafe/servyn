import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, ShieldCheck, Sparkles } from "lucide-react";
import { SiteFooter } from "@/components/home/SiteFooter";
import { SiteHeader } from "@/components/home/SiteHeader";
import { JsonLdScript } from "@/components/seo/JsonLdScript";
import { buildArticleSchema } from "@/lib/seo/json-ld";
import { buildMetadata, SITE_URL } from "@/lib/seo/metadata";

export const metadata: Metadata = buildMetadata({
  title: "How AI Match Works — Servyn",
  description:
    "Learn what Servyn AI Match sends to the AI provider, what is never shared, how results are grounded in public listings, and how to opt out.",
  canonical: `${SITE_URL}/ai-match/how-it-works`,
  ogType: "article",
  publishedTime: "2026-12-09",
});

function getPublicAiProviderLabel(): string {
  const configured = process.env["AI_PROVIDER"];
  if (configured === "openai") return "OpenAI (via Vercel AI SDK)";
  if (configured === "anthropic") return "Anthropic (via Vercel AI SDK)";
  return "a trusted AI provider";
}

export default function HowAiMatchWorksPage() {
  const providerLabel = getPublicAiProviderLabel();
  const articleSchema = buildArticleSchema({
    headline: "How Servyn AI Match Works",
    description:
      "Transparency guide explaining what data AI Match uses, how results are grounded, and how to opt out to classic search.",
    url: `${SITE_URL}/ai-match/how-it-works`,
    datePublished: "2026-12-09",
    publisherName: "Servyn Ltd",
    publisherUrl: SITE_URL,
  });

  return (
    <div className="flex min-h-screen flex-col bg-cream text-ink">
      <JsonLdScript schema={articleSchema} />
      <SiteHeader />
      <main className="flex-1 pt-[var(--sv-hdr-h)]">
        <section className="bg-leaf-900 px-6 py-14 text-cream lg:px-8">
          <div className="mx-auto max-w-[820px]">
            <Link
              href="/ai-match"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-gold-300 hover:underline"
            >
              <ArrowLeft className="size-3.5" aria-hidden="true" />
              <span>Back to AI Match</span>
            </Link>
            <div className="mt-4 inline-flex items-center gap-1.5 rounded-full border border-gold-400/35 bg-gold-400/15 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.08em] text-gold-300">
              <Sparkles className="size-3.5" aria-hidden="true" />
              <span>Transparency &amp; Privacy</span>
            </div>
            <h1 className="mt-3 font-serif text-3xl font-medium sm:text-4xl">
              How AI Match works
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-cream-75">
              Servyn AI Match lets you describe what you need in plain English. Here is exactly how
              it works, what data is sent, and how you stay in control.
            </p>
          </div>
        </section>

        <section className="mx-auto max-w-[820px] space-y-6 px-6 py-10 lg:px-8">
          <article className="rounded-lg border border-line bg-surface p-6 shadow-soft">
            <h2 className="font-serif text-xl font-semibold text-ink">1. What AI Match does</h2>
            <p className="mt-2 text-sm leading-relaxed text-ink-2">
              When you submit a plain-English request, AI Match parses your service type,
              location hint, and budget, retrieves matching public service listings from Servyn&apos;s
              database using semantic similarity and postcode distance, and writes a short reason
              explaining why each result fits your request.
            </p>
          </article>

          <article className="rounded-lg border border-line bg-surface p-6 shadow-soft">
            <h2 className="font-serif text-xl font-semibold text-ink">
              2. What is sent to the AI provider
            </h2>
            <ul className="mt-3 list-disc space-y-1.5 pl-5 text-sm text-ink-2">
              <li>The plain-English search query you typed into the AI Match box.</li>
              <li>
                Public listing fields for candidate services: service title, category name,
                general service area, starting price, and public rating average.
              </li>
            </ul>
          </article>

          <article className="rounded-lg border border-line bg-surface p-6 shadow-soft">
            <h2 className="font-serif text-xl font-semibold text-ink">3. What is never sent</h2>
            <ul className="mt-3 list-disc space-y-1.5 pl-5 text-sm text-ink-2">
              <li>Your name, email address, phone number, or account profile details.</li>
              <li>Your home address or exact street-level location.</li>
              <li>Payment card details, booking history, or private chat messages.</li>
              <li>Your browsing history on Servyn.</li>
            </ul>
          </article>

          <article className="rounded-lg border border-line bg-surface p-6 shadow-soft">
            <h2 className="font-serif text-xl font-semibold text-ink">
              4. How results are grounded
            </h2>
            <div className="mt-2 flex items-start gap-2.5 text-sm leading-relaxed text-ink-2">
              <ShieldCheck className="mt-0.5 size-4 shrink-0 text-leaf-700" aria-hidden="true" />
              <p>
                Every match reason is generated strictly from the retrieved public listing fields.
                If a field is missing, it is omitted rather than invented. Results link directly to
                each provider&apos;s public Servyn profile so you can verify availability and
                pricing before booking.
              </p>
            </div>
          </article>

          <article className="rounded-lg border border-line bg-surface p-6 shadow-soft">
            <h2 className="font-serif text-xl font-semibold text-ink">5. How to opt out</h2>
            <p className="mt-2 text-sm leading-relaxed text-ink-2">
              AI Match is opt-in. You can choose &ldquo;Use classic search instead&rdquo; in the
              consent dialog, opt out for your current browser session, or use the{" "}
              <Link href="/search" className="font-semibold text-leaf-700 underline">
                classic keyword &amp; postcode search
              </Link>{" "}
              at any time. If consent is not given or the AI provider is unavailable, Servyn
              automatically falls back to classic search.
            </p>
          </article>

          <article className="rounded-lg border border-line bg-surface p-6 shadow-soft">
            <h2 className="font-serif text-xl font-semibold text-ink">
              6. The AI provider used
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-ink-2">
              Servyn currently routes AI Match requests through{" "}
              <span className="font-semibold text-ink">{providerLabel}</span>. See our{" "}
              <Link href="/data-sharing" className="font-semibold text-leaf-700 underline">
                Data Sharing &amp; Service Providers
              </Link>{" "}
              page for full subprocessor details.
            </p>
          </article>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
