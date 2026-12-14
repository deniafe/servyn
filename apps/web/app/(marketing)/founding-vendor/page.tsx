import type { Metadata } from "next";
import Link from "next/link";
import { CheckCircle2, Star, Users, Zap, ArrowRight, Gift } from "lucide-react";
import { SiteHeader } from "@/components/home/SiteHeader";
import { SiteFooter } from "@/components/home/SiteFooter";
import { JsonLdScript } from "@/components/seo/JsonLdScript";
import { buildFaqSchema, buildBreadcrumbSchema } from "@/lib/seo/json-ld";
import { buildMetadata, SITE_URL } from "@/lib/seo/metadata";

export const metadata: Metadata = buildMetadata({
  title: "Founding Vendor Offer — Servyn Manchester",
  description:
    "Join Servyn's founding cohort of Manchester Afro-Caribbean service providers. Reduced platform fee and priority placement during the launch period.",
  canonical: `${SITE_URL}/founding-vendor`,
  ogType: "website",
});

const STEPS = [
  {
    number: "01",
    title: "Apply to join",
    description:
      "Sign up with your invitation link or apply via /sign-up?intent=vendor. Tell us about your business and service area.",
  },
  {
    number: "02",
    title: "Complete verification",
    description:
      "Upload ID and business documents. We'll verify within 48 hours so you can go live quickly.",
  },
  {
    number: "03",
    title: "Publish your profile",
    description:
      "Add your services, photos, pricing, and availability. Your profile appears in search and AI Match immediately.",
  },
  {
    number: "04",
    title: "Enjoy founding status",
    description:
      "Your founding-vendor badge and reduced fee apply automatically. You'll get 30 days' notice before any change.",
  },
];

const FAQS = [
  {
    q: "What is the reduced platform fee?",
    a: "During the founding period, the standard 10% protected-payment fee is reduced for founding vendors. The exact reduced rate is confirmed at sign-up and shown in your early-adopter status on your dashboard.",
  },
  {
    q: "How long does the founding-vendor period last?",
    a: "The founding period runs until Servyn reaches 50 active Manchester vendors. You will receive at least 30 days' email notice before the standard fee applies.",
  },
  {
    q: "What is priority placement?",
    a: "Founding vendors appear higher in category search and AI Match results while the platform grows. This is our way of thanking early adopters for building the marketplace.",
  },
  {
    q: "Is Servyn free to join?",
    a: "Yes — listing your business is free. Servyn charges a platform fee (added on top of your price at checkout) only when a customer completes a booking and the payment is released to you.",
  },
];

export default function FoundingVendorPage() {
  const faqSchema = buildFaqSchema(FAQS.map((f) => ({ question: f.q, answer: f.a })));
  const breadcrumbSchema = buildBreadcrumbSchema([
    { name: "Home", url: SITE_URL },
    { name: "Founding Vendor Offer", url: `${SITE_URL}/founding-vendor` },
  ]);

  return (
    <>
      <JsonLdScript schema={faqSchema} />
      <JsonLdScript schema={breadcrumbSchema} />

      <SiteHeader />

      <main>
        {/* ── Hero (leaf-900 brand surface) ──────────────────────────────── */}
        <section className="relative overflow-hidden bg-leaf-900 pb-16 pt-20">
          {/* Diamond kente pattern */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 opacity-15"
            style={{ background: "var(--sv-diamond-pattern)" }}
          />
          <div className="relative mx-auto max-w-3xl px-5 text-center">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-gold-500/20 px-3 py-1 text-[12px] font-bold text-gold-300">
              <Star className="size-3.5 fill-gold-400 text-gold-400" />
              Founding Cohort · First 50 Manchester Vendors
            </span>
            <h1 className="mt-5 font-serif text-[clamp(2rem,5vw,3rem)] font-semibold leading-tight text-cream">
              Be one of Servyn&rsquo;s founding Manchester vendors
            </h1>
            <p className="mt-5 text-[1.05rem] leading-relaxed text-cream/75">
              Join the launch cohort of Afro-Caribbean service providers on the UK&rsquo;s first
              dedicated marketplace for our community. Reduced fees, priority placement, and a
              founding-vendor badge — your reward for building Servyn with us.
            </p>
            <div className="mt-8 flex flex-col items-center gap-3 sm:flex-row sm:justify-center">
              <Link
                href="/sign-up?intent=vendor"
                className="inline-flex items-center gap-2 rounded-full bg-linear-to-b from-grad-gold-1 to-grad-gold-2 px-7 py-3.5 text-[15px] font-semibold text-gold-ink shadow-gold hover:brightness-105"
              >
                Apply as a founding vendor
                <ArrowRight className="size-4" />
              </Link>
              <Link
                href="/list-with-us"
                className="inline-flex items-center rounded-full border border-cream/20 bg-cream/8 px-6 py-3.5 text-[14px] font-medium text-cream/80 hover:bg-cream/15"
              >
                Learn about listing
              </Link>
            </div>
          </div>
        </section>

        {/* ── Early-adopter offer card ───────────────────────────────────── */}
        <section className="bg-cream py-16">
          <div className="mx-auto max-w-3xl px-5">
            <div className="rounded-[20px] border-2 border-gold-400 bg-surface p-8 shadow-gold">
              <div className="mb-6 flex items-center gap-3">
                <span className="flex size-10 items-center justify-center rounded-full bg-gold-100">
                  <Gift className="size-5 text-gold-600" />
                </span>
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-gold-600">
                    Early-adopter offer
                  </p>
                  <h2 className="font-serif text-[1.3rem] font-semibold text-ink">
                    What founding vendors receive
                  </h2>
                </div>
              </div>
              <ul className="space-y-4">
                {[
                  {
                    icon: CheckCircle2,
                    title: "Reduced platform fee during the launch period",
                    desc: "Instead of the standard 10% protected-payment fee, founding vendors receive a reduced rate — confirmed at sign-up and displayed in your vendor dashboard.",
                  },
                  {
                    icon: Star,
                    title: "Priority placement in search and AI Match",
                    desc: "Your profile appears higher in category pages, local search, and our AI Match recommendations while the platform grows.",
                  },
                  {
                    icon: Users,
                    title: "Founding-vendor badge on your profile",
                    desc: "A visible badge on your public vendor profile showing customers you were one of the first to join the Servyn community.",
                  },
                  {
                    icon: Zap,
                    title: "Dedicated onboarding support",
                    desc: "Direct access to the Servyn team during setup. We'll help you create a great profile and go live quickly.",
                  },
                ].map(({ icon: Icon, title, desc }) => (
                  <li key={title} className="flex gap-4">
                    <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full bg-mint">
                      <Icon className="size-4 text-leaf-700" />
                    </span>
                    <div>
                      <p className="text-[14px] font-semibold text-ink">{title}</p>
                      <p className="mt-0.5 text-[13px] text-mut">{desc}</p>
                    </div>
                  </li>
                ))}
              </ul>
              <p className="mt-6 rounded-md bg-surface-2 px-4 py-3 text-[12.5px] text-mut">
                You will receive at least 30 days&rsquo; email notice before any change to your fee
                rate takes effect. The standard 10% protected-payment fee is added on top of your
                price at checkout when the founding period ends.
              </p>
            </div>
          </div>
        </section>

        {/* ── How it works ───────────────────────────────────────────────── */}
        <section className="bg-surface py-16">
          <div className="mx-auto max-w-4xl px-5">
            <h2 className="mb-10 text-center font-serif text-[clamp(1.5rem,3vw,2rem)] font-semibold text-ink">
              How it works
            </h2>
            <div className="grid gap-6 sm:grid-cols-2">
              {STEPS.map((step) => (
                <div
                  key={step.number}
                  className="rounded-[16px] border border-line bg-surface p-6 shadow-soft"
                >
                  <span className="font-serif text-[2rem] font-semibold text-gold-400">
                    {step.number}
                  </span>
                  <h3 className="mt-2 text-[1rem] font-semibold text-ink">{step.title}</h3>
                  <p className="mt-1.5 text-[13.5px] leading-relaxed text-mut">
                    {step.description}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ── FAQ ────────────────────────────────────────────────────────── */}
        <section className="bg-cream py-16">
          <div className="mx-auto max-w-2xl px-5">
            <h2 className="mb-8 text-center font-serif text-[clamp(1.4rem,2.5vw,1.8rem)] font-semibold text-ink">
              Frequently asked questions
            </h2>
            <dl className="space-y-5">
              {FAQS.map((faq) => (
                <div
                  key={faq.q}
                  className="rounded-[14px] border border-line bg-surface p-5 shadow-soft"
                >
                  <dt className="text-[14px] font-semibold text-ink">{faq.q}</dt>
                  <dd className="mt-2 text-[13.5px] leading-relaxed text-mut">{faq.a}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>

        {/* ── CTA ────────────────────────────────────────────────────────── */}
        <section className="bg-leaf-900 py-16">
          <div className="mx-auto max-w-xl px-5 text-center">
            <h2 className="font-serif text-[clamp(1.5rem,3vw,2rem)] font-semibold text-cream">
              Ready to join the founding cohort?
            </h2>
            <p className="mt-3 text-[1rem] text-cream/70">
              Limited to the first 50 active Manchester vendors. Apply today and lock in your
              founding-vendor status.
            </p>
            <Link
              href="/sign-up?intent=vendor"
              className="mt-7 inline-flex items-center gap-2 rounded-full bg-linear-to-b from-grad-gold-1 to-grad-gold-2 px-8 py-4 text-[15px] font-semibold text-gold-ink shadow-gold hover:brightness-105"
            >
              Apply as a founding vendor
              <ArrowRight className="size-4" />
            </Link>
          </div>
        </section>
      </main>

      <SiteFooter />
    </>
  );
}
