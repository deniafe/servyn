import type { Metadata } from "next";
import Link from "next/link";
import { JsonLdScript } from "@/components/seo/JsonLdScript";
import { buildMetadata } from "@/lib/seo/metadata";
import { ShieldCheck, AlertTriangle, Lock } from "lucide-react";

export const metadata: Metadata = buildMetadata({
  title: "Safety centre | Servyn",
  description:
    "How to stay safe on Servyn — what verification means, protected payment, childcare safeguarding, and how to report a concern.",
  canonical: "/safety",
});

const jsonLd = {
  "@context": "https://schema.org",
  "@type": "WebPage",
  name: "Safety centre",
  url: `${process.env["NEXT_PUBLIC_APP_URL"] ?? "https://servyn.co.uk"}/safety`,
  description:
    "How to stay safe on Servyn — what verification means, protected payment, childcare safeguarding, and how to report a concern.",
};

export default function SafetyCentrePage() {
  return (
    <>
      <JsonLdScript schema={jsonLd} />
      <main className="mx-auto max-w-[720px] px-6 py-14">
        <p className="mb-2 text-[11px] font-bold uppercase tracking-[0.14em] text-leaf-700">
          Trust &amp; Safety
        </p>
        <h1 className="mb-4 font-serif text-[2rem] font-semibold leading-tight text-ink">
          Safety centre
        </h1>
        <p className="mb-10 text-[15px] leading-[1.7] text-ink-2">
          Servyn is designed to be a safe and trustworthy place for customers and service
          providers. Here is what we do to protect everyone — and what to do if something
          goes wrong.
        </p>

        <div className="mb-8 grid gap-5 sm:grid-cols-3">
          {[
            {
              icon: ShieldCheck,
              title: "Verified providers",
              body: "Every vendor submits government-issued ID and business evidence before going live. Childcare providers go through additional enhanced checks.",
            },
            {
              icon: Lock,
              title: "Protected payment",
              body: "Your payment is held securely until you confirm the service was completed or 48 hours have passed. You can raise a dispute at any point.",
            },
            {
              icon: AlertTriangle,
              title: "Report a problem",
              body: "You can report any vendor, listing, review, or message. Safeguarding concerns have a dedicated fast-track route.",
            },
          ].map(({ icon: Icon, title, body }) => (
            <div
              key={title}
              className="rounded-lg border border-line bg-surface p-5 shadow-soft"
            >
              <div className="mb-3 flex size-9 items-center justify-center rounded-full bg-leaf-50">
                <Icon className="size-4.5 text-leaf-700" aria-hidden="true" />
              </div>
              <p className="mb-1 text-[13.5px] font-semibold text-ink">{title}</p>
              <p className="text-[13px] leading-[1.6] text-ink-2">{body}</p>
            </div>
          ))}
        </div>

        <section className="mb-10">
          <h2 className="mb-3 font-serif text-[1.2rem] font-semibold text-ink">
            Staying safe as a customer
          </h2>
          <ul className="space-y-2.5">
            {[
              "Book and pay through Servyn — never pay outside the platform.",
              "Review the vendor's profile, qualifications, and recent reviews before booking.",
              "Use the in-app chat to ask questions before accepting the booking.",
              "For childcare, read our childcare verification page to understand what Servyn checks.",
              "If something feels wrong, report it using the flag on any listing, booking, or message.",
            ].map((item) => (
              <li key={item} className="flex items-start gap-3 text-[14px] leading-[1.6] text-ink-2">
                <span className="mt-2 size-1.5 shrink-0 rounded-full bg-leaf-700" aria-hidden="true" />
                {item}
              </li>
            ))}
          </ul>
        </section>

        <section className="mb-10">
          <h2 className="mb-3 font-serif text-[1.2rem] font-semibold text-ink">
            Staying safe as a vendor
          </h2>
          <ul className="space-y-2.5">
            {[
              "Keep your verification documents current — expired documents will pause your listings.",
              "Communicate with customers only through the Servyn chat until payment is secured.",
              "Report any customer behaviour that makes you uncomfortable — your safety matters too.",
              "Never share payment details or ask for payment outside the Servyn platform.",
            ].map((item) => (
              <li key={item} className="flex items-start gap-3 text-[14px] leading-[1.6] text-ink-2">
                <span className="mt-2 size-1.5 shrink-0 rounded-full bg-leaf-700" aria-hidden="true" />
                {item}
              </li>
            ))}
          </ul>
        </section>

        <section className="mb-10 rounded-lg border border-leaf-200 bg-leaf-50 p-6">
          <h2 className="mb-2 font-serif text-[1.2rem] font-semibold text-ink">
            Childcare safeguarding
          </h2>
          <p className="mb-4 text-[13.5px] leading-[1.6] text-ink-2">
            Childcare providers on Servyn go through enhanced verification including DBS checks,
            qualification checks, and professional references. We verify documents — we do not
            supervise care or certify suitability.
          </p>
          <Link
            href="/childcare-safeguarding"
            className="text-[13.5px] font-semibold text-leaf-700 hover:text-leaf-900"
          >
            What Servyn checks for childcare providers →
          </Link>
        </section>

        <section className="rounded-lg border border-line bg-surface p-6 shadow-soft">
          <h2 className="mb-2 font-serif text-[1.1rem] font-semibold text-ink">
            Report a concern
          </h2>
          <p className="mb-1 text-[13.5px] text-ink-2">
            Use the flag icon on any listing, booking, review, or message to report a problem.
          </p>
          <p className="mb-4 text-[13.5px] text-ink-2">
            For safeguarding concerns related to a childcare booking:
          </p>
          <Link
            href="/report/safeguarding"
            className="inline-flex items-center rounded-full bg-leaf-800 px-5 py-2.5 text-[13.5px] font-semibold text-cream hover:bg-leaf-700 active:scale-[0.97]"
          >
            Report a safeguarding concern
          </Link>
          <p className="mt-4 text-[12.5px] font-semibold text-blush-d">
            If a child is at immediate risk, call 999.
          </p>
        </section>
      </main>
    </>
  );
}
