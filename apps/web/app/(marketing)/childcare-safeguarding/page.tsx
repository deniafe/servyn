import type { Metadata } from "next";
import Link from "next/link";
import { JsonLdScript } from "@/components/seo/JsonLdScript";
import { buildMetadata } from "@/lib/seo/metadata";

export const metadata: Metadata = buildMetadata({
  title: "Childcare verification — what Servyn checks | Servyn",
  description:
    "Servyn checks government-issued ID, enhanced DBS certificates, qualifications and references for childcare providers. We do not supervise care or certify suitability.",
  canonical: "/childcare-safeguarding",
});

const jsonLd = {
  "@context": "https://schema.org",
  "@type": "WebPage",
  name: "Childcare verification — what Servyn checks",
  url: `${process.env["NEXT_PUBLIC_APP_URL"] ?? "https://servyn.co.uk"}/childcare-safeguarding`,
  description:
    "What Servyn checks for childcare providers and what it does not certify.",
};

export default function ChildcareSafeguardingPage() {
  return (
    <>
      <JsonLdScript schema={jsonLd} />
      <main className="mx-auto max-w-[720px] px-6 py-14">
        <p className="mb-2 text-[11px] font-bold uppercase tracking-[0.14em] text-leaf-700">
          Trust &amp; Safety
        </p>
        <h1 className="mb-4 font-serif text-[2rem] font-semibold leading-tight text-ink">
          Childcare verification — what Servyn checks
        </h1>
        <p className="mb-10 text-[15px] leading-[1.7] text-ink-2">
          Every childcare provider listed on Servyn goes through additional document checks before
          they can accept bookings. This page explains exactly what we verify and what we do not.
        </p>

        <section className="mb-10">
          <h2 className="mb-4 font-serif text-[1.3rem] font-semibold text-ink">
            What Servyn checks
          </h2>
          <ul className="space-y-3">
            {[
              "Government-issued photo ID — passport or UK driving licence, current and in the provider's name.",
              "Current enhanced DBS certificate — Disclosure and Barring Service enhanced check, dated within the last three years.",
              "Proof of relevant qualification — for example a Level 3 Childcare diploma, CACHE certificate, or equivalent. The certificate must show the provider's name and issuing body.",
              "Two professional references — from previous employers or professional contacts relevant to the service category.",
              "Proof of business registration or sole-trader status — Companies House letter, UTR confirmation, or VAT certificate.",
              "Acceptance of Servyn's safeguarding policy — a declaration that the provider has a written safeguarding policy in place.",
            ].map((item) => (
              <li key={item} className="flex items-start gap-3 text-[14px] leading-[1.7] text-ink-2">
                <span className="mt-2 size-1.5 shrink-0 rounded-full bg-leaf-700" aria-hidden="true" />
                {item}
              </li>
            ))}
          </ul>
        </section>

        <section className="mb-10 rounded-lg border border-line bg-surface p-6 shadow-soft">
          <h2 className="mb-3 font-serif text-[1.2rem] font-semibold text-ink">
            What Servyn does not do
          </h2>
          <ul className="space-y-2.5">
            {[
              "We do not supervise providers or observe their practice.",
              "We do not conduct interviews or make assessments of care quality.",
              "We do not certify suitability for any role or family.",
              "We do not check Ofsted registration or childminder agency registration — providers are responsible for obtaining any registration required by law.",
              "We do not guarantee outcomes or the safety of any booking.",
              "We do not make any representation beyond the documents submitted to us.",
            ].map((item) => (
              <li key={item} className="flex items-start gap-3 text-[13.5px] leading-[1.6] text-ink-2">
                <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-blush-d" aria-hidden="true" />
                {item}
              </li>
            ))}
          </ul>
        </section>

        <section className="mb-10">
          <h2 className="mb-4 font-serif text-[1.2rem] font-semibold text-ink">
            Your responsibilities as a parent or guardian
          </h2>
          <p className="text-[14px] leading-[1.7] text-ink-2">
            You remain responsible for assessing whether a provider is suitable for your family.
            We encourage you to read provider profiles carefully, check reviews, ask questions
            before booking, and meet the provider if appropriate. The booking platform and
            protected payment are tools to help you — they are not a substitute for your own
            judgement.
          </p>
        </section>

        <section className="mb-10">
          <h2 className="mb-4 font-serif text-[1.2rem] font-semibold text-ink">
            Safeguarding declaration
          </h2>
          <p className="text-[14px] leading-[1.7] text-ink-2">
            All childcare providers on Servyn accept our safeguarding policy before their listing
            goes live. By accepting, they confirm they have a written safeguarding policy in
            place and that they will comply with it throughout any booking.
          </p>
        </section>

        <section className="rounded-lg border border-leaf-200 bg-leaf-50 p-6">
          <h2 className="mb-2 font-serif text-[1.1rem] font-semibold text-ink">
            Report a concern
          </h2>
          <p className="mb-4 text-[13.5px] text-ink-2">
            If you have a safeguarding concern about a booking or provider, please report it.
            If a child is at immediate risk, call <strong>999</strong> first.
          </p>
          <Link
            href="/report/safeguarding"
            className="inline-flex items-center rounded-full bg-leaf-800 px-5 py-2.5 text-[13.5px] font-semibold text-cream hover:bg-leaf-700 active:scale-[0.97]"
          >
            Report a safeguarding concern
          </Link>
        </section>
      </main>
    </>
  );
}
