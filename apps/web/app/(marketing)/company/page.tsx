import type { Metadata } from "next";
import Link from "next/link";
import { Building2, FileText, Mail, ShieldCheck } from "lucide-react";
import { LegalPageShell } from "@/components/legal/LegalPageShell";
import { COMPANY_LEGAL, LEGAL_LINKS } from "@/lib/legal-config";

export const metadata: Metadata = {
  title: "Company Details — Servyn",
  description:
    "Registered company details, ICO registration status, registered office, and legal contacts for SERVYN LTD.",
};

export default function CompanyDetailsPage() {
  return (
    <LegalPageShell
      eyebrow="Corporate & Regulatory Information"
      title="Company Details"
      subtitle={`Official corporate, data-protection, and contact information for ${COMPANY_LEGAL.legalName}.`}
      activePath="/company"
    >
      <section className="rounded-lg border border-line bg-surface p-6 shadow-soft">
        <h2 className="flex items-center gap-2 font-serif text-xl font-semibold text-ink">
          <Building2 className="size-5 text-leaf-700" aria-hidden="true" />
          <span>Registered Entity</span>
        </h2>
        <dl className="mt-4 grid gap-4 sm:grid-cols-2">
          <div className="rounded-md border border-line bg-surface-2 p-4">
            <dt className="text-xs font-semibold uppercase tracking-wide text-mut">Legal name</dt>
            <dd className="mt-1 font-serif text-base font-semibold text-ink">
              {COMPANY_LEGAL.legalName}
            </dd>
          </div>
          <div className="rounded-md border border-line bg-surface-2 p-4">
            <dt className="text-xs font-semibold uppercase tracking-wide text-mut">
              Companies House number
            </dt>
            <dd className="mt-1 font-serif text-base font-semibold text-ink">
              {COMPANY_LEGAL.companyNumber}
            </dd>
          </div>
          <div className="rounded-md border border-line bg-surface-2 p-4">
            <dt className="text-xs font-semibold uppercase tracking-wide text-mut">
              Incorporation date &amp; jurisdiction
            </dt>
            <dd className="mt-1 text-sm font-medium text-ink">
              {COMPANY_LEGAL.incorporationDate} ({COMPANY_LEGAL.jurisdiction})
            </dd>
          </div>
          <div className="rounded-md border border-line bg-surface-2 p-4">
            <dt className="text-xs font-semibold uppercase tracking-wide text-mut">
              ICO registration
            </dt>
            <dd className="mt-1 text-sm font-medium text-ink">{COMPANY_LEGAL.icoDisplay}</dd>
          </div>
          <div className="rounded-md border border-line bg-surface-2 p-4 sm:col-span-2">
            <dt className="text-xs font-semibold uppercase tracking-wide text-mut">
              Registered office address
            </dt>
            <dd className="mt-1 text-sm font-medium text-ink">{COMPANY_LEGAL.registeredOffice}</dd>
          </div>
          <div className="rounded-md border border-line bg-surface-2 p-4 sm:col-span-2">
            <dt className="text-xs font-semibold uppercase tracking-wide text-mut">VAT status</dt>
            <dd className="mt-1 text-sm text-ink-2">{COMPANY_LEGAL.vatStatusText}</dd>
          </div>
        </dl>
      </section>

      <section className="rounded-lg border border-line bg-surface p-6 shadow-soft">
        <h2 className="flex items-center gap-2 font-serif text-xl font-semibold text-ink">
          <Mail className="size-5 text-leaf-700" aria-hidden="true" />
          <span>Official Contact Channels</span>
        </h2>
        <ul className="mt-4 space-y-2.5">
          <li>
            <strong className="text-ink">General, support &amp; complaints:</strong>{" "}
            <a
              href={`mailto:${COMPANY_LEGAL.contactEmail}`}
              className="font-medium text-leaf-700 hover:underline"
            >
              {COMPANY_LEGAL.contactEmail}
            </a>
          </li>
          <li>
            <strong className="text-ink">Data protection &amp; UK GDPR rights requests:</strong>{" "}
            <a
              href={`mailto:${COMPANY_LEGAL.privacyEmail}`}
              className="font-medium text-leaf-700 hover:underline"
            >
              {COMPANY_LEGAL.privacyEmail}
            </a>
          </li>
          <li>
            <strong className="text-ink">Postal address:</strong> Data Protection,{" "}
            {COMPANY_LEGAL.legalName}, {COMPANY_LEGAL.registeredOffice}.
          </li>
        </ul>
      </section>

      <section className="rounded-lg border border-line bg-surface p-6 shadow-soft">
        <h2 className="flex items-center gap-2 font-serif text-xl font-semibold text-ink">
          <ShieldCheck className="size-5 text-leaf-700" aria-hidden="true" />
          <span>Payments &amp; Marketplace Role</span>
        </h2>
        <p className="mt-3">
          {COMPANY_LEGAL.legalName} operates the online marketplace at{" "}
          <span className="font-medium text-ink">{COMPANY_LEGAL.siteDomain}</span>. Independent
          vendors and sellers provide the services and products listed on Servyn. Card payments and
          vendor payouts are processed by Stripe. Protected payment is a Stripe-held payment
          arrangement; Servyn never holds customer money in its own bank account.
        </p>
      </section>

      <section className="rounded-lg border border-line bg-surface p-6 shadow-soft">
        <h2 className="flex items-center gap-2 font-serif text-xl font-semibold text-ink">
          <FileText className="size-5 text-leaf-700" aria-hidden="true" />
          <span>Published Policies &amp; Registers</span>
        </h2>
        <ul className="mt-4 grid gap-2.5 sm:grid-cols-2">
          {LEGAL_LINKS.filter((item) => item.href !== "/company").map((item) => (
            <li key={item.href}>
              <Link
                href={item.href}
                className="flex items-center justify-between rounded-md border border-line bg-surface-2 px-4 py-3 text-sm font-semibold text-leaf-800 transition-colors hover:border-line-2 hover:bg-leaf-50"
              >
                <span>{item.label}</span>
                <span aria-hidden="true">→</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </LegalPageShell>
  );
}
