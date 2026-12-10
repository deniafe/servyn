import type { Metadata } from "next";
import Link from "next/link";
import { CheckCircle2, ShieldCheck, UserCheck, Zap, Banknote, ArrowRight } from "lucide-react";
import { SiteHeader } from "@/components/home/SiteHeader";
import { SiteFooter } from "@/components/home/SiteFooter";
import { JsonLdScript } from "@/components/seo/JsonLdScript";
import { buildFaqSchema, buildBreadcrumbSchema } from "@/lib/seo/json-ld";
import { buildMetadata, SITE_URL } from "@/lib/seo/metadata";

export const metadata: Metadata = buildMetadata({
  title: "List Your Business on Servyn — Manchester Afro-Caribbean Marketplace",
  description:
    "Offer services or sell African products on Servyn. Free to list. 10% protected-payment fee added at checkout. Manchester launch cohort open.",
  canonical: `${SITE_URL}/list-with-us`,
  ogType: "website",
});

const STEPS = [
  {
    number: "01",
    title: "Sign up",
    description:
      "Create your Servyn account with Google. Choose the vendor or seller role — you can do both.",
  },
  {
    number: "02",
    title: "Set up your profile",
    description:
      "Add your business name, services or products, pricing, photos, and service area. We'll verify your identity before you go live.",
  },
  {
    number: "03",
    title: "Go live",
    description:
      "Once verified, your profile appears in search and category pages. Customers can find you, message you, and book instantly.",
  },
  {
    number: "04",
    title: "Get paid",
    description:
      "Stripe processes payments securely. After the customer confirms the service is complete, funds are transferred to your account within the standard Stripe payout window.",
  },
] as const;

const FAQS = [
  {
    question: "Is Servyn free to list on?",
    answer:
      "Yes. There is no monthly subscription. Servyn adds a transparent 10% protected-payment fee on top of your price at checkout — so if you charge £45.00, the customer pays £49.50 and you receive £45.00 on confirmation.",
  },
  {
    question: "How do I get paid?",
    answer:
      "Stripe processes all payments. After a customer confirms the service was completed satisfactorily — or 48 hours pass with no dispute — the funds transfer to your connected Stripe account. Downloadable records are available so you can share them with your accountant.",
  },
  {
    question: "What categories can I list in?",
    answer:
      "Hair & Beauty, Barbering & Grooming, Events & Celebrations, Event Decoration, DJs & MCs, Catering & Food, Cakes & Baking, Childcare & Family Support, Fashion & Tailoring, Home Services, and African Products. More categories launch with the platform.",
  },
  {
    question: "Who can join Servyn?",
    answer:
      "Any Afro-Caribbean service provider or African product seller based in or serving Greater Manchester. You must pass an identity check before your listing goes live. Childcare providers require additional verification including a current DBS check.",
  },
] as const;

const TRUST_POINTS = [
  { icon: UserCheck, label: "ID-verified providers" },
  { icon: ShieldCheck, label: "Protected payment via Stripe" },
  { icon: Zap, label: "Manchester launch cohort open" },
  { icon: Banknote, label: "You keep 100% of your price" },
] as const;

export default function ListWithUsPage() {
  const faqSchema = buildFaqSchema(FAQS.map((f) => ({ question: f.question, answer: f.answer })));
  const breadcrumbs = buildBreadcrumbSchema([
    { name: "Home", url: SITE_URL },
    { name: "List your business", url: `${SITE_URL}/list-with-us` },
  ]);

  return (
    <div className="flex min-h-screen flex-col bg-cream text-ink">
      <SiteHeader />
      <JsonLdScript schema={[breadcrumbs, faqSchema]} />

      <main className="flex-1 pt-[var(--sv-hdr-h)]">
        {/* Hero */}
        <section className="relative overflow-hidden bg-leaf-900 py-20 text-cream">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 opacity-15"
            style={{ background: "var(--sv-diamond-pattern)" }}
          />
          <div className="relative mx-auto w-full max-w-[1240px] px-6 lg:px-8">
            <p className="inline-flex items-center gap-2 text-[11px] font-bold tracking-[0.14em] uppercase text-gold-300">
              <span aria-hidden="true" className="inline-block h-[1.5px] w-6 bg-gold-400" />
              Grow your business
            </p>
            <h1 className="mt-4 max-w-[22ch] font-serif text-[clamp(2.2rem,4.5vw,3.5rem)] font-semibold leading-[1.08] tracking-[-0.025em] text-cream">
              List your business on Servyn
            </h1>
            <p className="mt-4 max-w-[50ch] text-[16px] leading-[1.6] text-cream-75">
              Reach Manchester&apos;s Afro-Caribbean community. Free to list — Servyn adds a
              transparent 10% protected-payment fee at checkout. You keep 100% of your price.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-4">
              <Link
                href="/sign-up?intent=vendor"
                className="inline-flex items-center gap-2 rounded-full bg-linear-to-b from-grad-gold-1 to-grad-gold-2 px-6 py-3.5 text-sm font-semibold text-gold-ink shadow-gold active:scale-[0.97] transition-transform"
              >
                Start listing free
                <ArrowRight className="size-4" strokeWidth={1.75} aria-hidden="true" />
              </Link>
              <Link
                href="/pricing"
                className="text-[14px] font-semibold text-cream-75 hover:text-cream transition-colors"
              >
                See pricing details →
              </Link>
            </div>
          </div>
        </section>

        {/* Trust strip */}
        <section className="border-b border-line bg-surface">
          <div className="mx-auto w-full max-w-[1240px] px-6 py-5 lg:px-8">
            <div className="flex flex-wrap items-center gap-x-8 gap-y-3">
              {TRUST_POINTS.map(({ icon: Icon, label }) => (
                <span
                  key={label}
                  className="inline-flex items-center gap-2 text-[13px] font-medium text-ink-2"
                >
                  <Icon
                    className="size-4 shrink-0 text-leaf-600"
                    strokeWidth={1.5}
                    aria-hidden="true"
                  />
                  {label}
                </span>
              ))}
            </div>
          </div>
        </section>

        {/* Fee explainer */}
        <section className="mx-auto w-full max-w-[1240px] px-6 py-14 lg:px-8">
          <div className="grid gap-10 lg:grid-cols-2 lg:items-center">
            <div>
              <p className="inline-flex items-center gap-2 text-[11px] font-bold tracking-[0.14em] uppercase text-gold-600">
                <span aria-hidden="true" className="inline-block h-[1.5px] w-6 bg-gold-500" />
                Simple pricing
              </p>
              <h2 className="mt-3 font-serif text-[clamp(1.6rem,2.8vw,2.2rem)] font-semibold leading-[1.15] tracking-[-0.02em] text-ink">
                Free to list. You keep 100% of your price.
              </h2>
              <p className="mt-4 text-[15px] leading-[1.6] text-ink-2">
                No monthly subscription. Servyn adds a transparent 10% protected-payment fee on top
                of your price at checkout — not taken from your earnings.
              </p>
              <div className="mt-5 rounded-lg border border-line bg-surface p-5">
                <p className="text-[13px] font-semibold text-mut uppercase tracking-wider">
                  Example
                </p>
                <div className="mt-3 space-y-2">
                  <div className="flex items-center justify-between text-[14px]">
                    <span className="text-ink-2">Your service price</span>
                    <span className="font-semibold text-ink">£45.00</span>
                  </div>
                  <div className="flex items-center justify-between text-[14px]">
                    <span className="text-ink-2">Servyn fee (10%, paid by customer)</span>
                    <span className="font-semibold text-ink">£4.50</span>
                  </div>
                  <div className="border-t border-line pt-2 flex items-center justify-between text-[14px]">
                    <span className="text-ink-2">Customer pays</span>
                    <span className="font-semibold text-ink">£49.50</span>
                  </div>
                  <div className="flex items-center justify-between text-[14px]">
                    <span className="font-semibold text-leaf-700">You receive</span>
                    <span className="font-serif text-[1.1rem] font-semibold text-ink">£45.00</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Early adopter card */}
            <div className="rounded-xl border-2 border-gold-400 bg-leaf-950 p-7 text-cream shadow-lift">
              <p className="text-[11px] font-bold uppercase tracking-wider text-gold-300">
                Manchester Launch Cohort
              </p>
              <h3 className="mt-3 font-serif text-[1.6rem] font-semibold text-cream">
                Early Adopter offer
              </h3>
              <p className="mt-3 text-[14px] leading-[1.6] text-cream-75">
                The first cohort of Manchester vendors gets a reduced platform fee and priority
                placement in search and AI Match results during the launch period.
              </p>
              <ul className="mt-5 space-y-2.5">
                {[
                  "Reduced platform fee during launch",
                  "Priority placement in search",
                  "Dedicated Manchester onboarding support",
                  "Zero monthly subscription fees",
                ].map((feature) => (
                  <li key={feature} className="flex items-start gap-2 text-[14px] text-cream-75">
                    <CheckCircle2
                      className="mt-0.5 size-4 shrink-0 text-gold-400"
                      aria-hidden="true"
                    />
                    {feature}
                  </li>
                ))}
              </ul>
              <Link
                href="/sign-up?intent=vendor"
                className="mt-7 inline-flex w-full items-center justify-center rounded-full bg-linear-to-b from-grad-gold-1 to-grad-gold-2 px-5 py-3 text-sm font-semibold text-gold-ink shadow-gold active:scale-[0.97] transition-transform"
              >
                Claim your Manchester spot
              </Link>
            </div>
          </div>
        </section>

        {/* How it works */}
        <section className="border-t border-line bg-surface">
          <div className="mx-auto w-full max-w-[1240px] px-6 py-14 lg:px-8">
            <p className="inline-flex items-center gap-2 text-[11px] font-bold tracking-[0.14em] uppercase text-gold-600">
              <span aria-hidden="true" className="inline-block h-[1.5px] w-6 bg-gold-500" />
              Getting started
            </p>
            <h2 className="mt-3 font-serif text-[clamp(1.6rem,2.8vw,2.2rem)] font-semibold leading-[1.15] tracking-[-0.02em] text-ink">
              How it works
            </h2>
            <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
              {STEPS.map((step) => (
                <div
                  key={step.number}
                  className="rounded-lg border border-line bg-cream p-6 shadow-soft"
                >
                  <p className="font-serif text-[2.2rem] font-semibold leading-none text-leaf-200">
                    {step.number}
                  </p>
                  <p className="mt-3 font-semibold text-ink">{step.title}</p>
                  <p className="mt-2 text-[13.5px] leading-[1.55] text-ink-2">{step.description}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* FAQ */}
        <section className="mx-auto w-full max-w-[1240px] px-6 py-14 lg:px-8">
          <h2 className="font-serif text-[clamp(1.4rem,2.5vw,1.8rem)] font-semibold text-ink">
            Frequently asked questions
          </h2>
          <dl className="mt-6 divide-y divide-line">
            {FAQS.map((faq) => (
              <div key={faq.question} className="py-5">
                <dt className="font-semibold text-ink">{faq.question}</dt>
                <dd className="mt-2 text-[14px] leading-[1.6] text-ink-2">{faq.answer}</dd>
              </div>
            ))}
          </dl>
        </section>

        {/* Footer CTA */}
        <section className="bg-leaf-900 py-16 text-center text-cream">
          <div className="mx-auto max-w-[600px] px-6">
            <p className="font-serif text-[clamp(1.6rem,3vw,2.2rem)] font-semibold text-cream">
              Ready to grow your business?
            </p>
            <p className="mt-3 text-[15px] text-cream-75">
              Join Manchester&apos;s Afro-Caribbean marketplace. Free to list, no monthly fees.
            </p>
            <Link
              href="/sign-up?intent=vendor"
              className="mt-7 inline-flex items-center gap-2 rounded-full bg-linear-to-b from-grad-gold-1 to-grad-gold-2 px-7 py-3.5 text-sm font-semibold text-gold-ink shadow-gold active:scale-[0.97] transition-transform"
            >
              Start listing free
              <ArrowRight className="size-4" strokeWidth={1.75} aria-hidden="true" />
            </Link>
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
