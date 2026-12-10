import type { Metadata } from "next";
import Link from "next/link";
import { Database, Globe2, Shield } from "lucide-react";
import { LegalPageShell } from "@/components/legal/LegalPageShell";
import { COMPANY_LEGAL, INDEPENDENT_CONTROLLERS, SUBPROCESSORS } from "@/lib/legal-config";

export const metadata: Metadata = {
  title: "Data Sharing & Subprocessors — Servyn",
  description:
    "Service providers, subprocessors, independent controllers, and international data transfer safeguards used by SERVYN LTD.",
};

export default function DataSharingPage() {
  return (
    <LegalPageShell
      eyebrow="Transparency & Subprocessors"
      title="Data Sharing & Service Providers"
      subtitle={`Who processes personal data on behalf of ${COMPANY_LEGAL.legalName}, why, where data is processed, and which UK GDPR safeguards apply.`}
      activePath="/data-sharing"
    >
      <section className="rounded-lg border border-line bg-surface p-6 shadow-soft">
        <h2 className="flex items-center gap-2 font-serif text-xl font-semibold text-ink">
          <Database className="size-5 text-leaf-700" aria-hidden="true" />
          <span>Service Providers Who Work For Us (Subprocessors)</span>
        </h2>
        <p className="mt-2">
          These suppliers process personal information on our instructions under written contracts
          that meet UK GDPR Article 28. We never sell your personal information.
        </p>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs sm:text-sm">
            <thead>
              <tr className="border-b border-line bg-surface-2 text-ink">
                <th className="px-3 py-2.5 font-semibold">Supplier</th>
                <th className="px-3 py-2.5 font-semibold">What they do</th>
                <th className="px-3 py-2.5 font-semibold">Where data is processed</th>
                <th className="px-3 py-2.5 font-semibold">Transfer safeguard</th>
                <th className="px-3 py-2.5 font-semibold">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {SUBPROCESSORS.map((supplier) => (
                <tr key={supplier.name} className="align-top">
                  <td className="px-3 py-3 font-semibold text-ink">{supplier.name}</td>
                  <td className="px-3 py-3 text-ink-2">{supplier.purpose}</td>
                  <td className="px-3 py-3 text-ink-2">{supplier.location}</td>
                  <td className="px-3 py-3 text-ink-2">{supplier.safeguard}</td>
                  <td className="px-3 py-3">
                    {supplier.status === "active" ? (
                      <span className="inline-block rounded-full bg-mint px-2.5 py-0.5 text-[11px] font-bold text-mint-d">
                        Active
                      </span>
                    ) : (
                      <span className="inline-block rounded-full bg-butter px-2.5 py-0.5 text-[11px] font-bold text-butter-d">
                        Pending selection
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="rounded-lg border border-line bg-surface p-6 shadow-soft">
        <h2 className="flex items-center gap-2 font-serif text-xl font-semibold text-ink">
          <Shield className="size-5 text-leaf-700" aria-hidden="true" />
          <span>Independent Controllers</span>
        </h2>
        <p className="mt-2">
          Some organisations receive data from Servyn and act as independent controllers under their
          own legal duties and privacy notices:
        </p>
        <ul className="mt-4 space-y-3">
          {INDEPENDENT_CONTROLLERS.map((controller) => (
            <li key={controller.name} className="rounded-md border border-line bg-surface-2 p-4">
              <p className="font-semibold text-ink">{controller.name}</p>
              <p className="mt-1 text-ink-2">{controller.role}</p>
              <p className="mt-1 text-xs text-mut">
                {controller.notes}{" "}
                {controller.privacyUrl ? (
                  <a
                    href={controller.privacyUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-semibold text-leaf-700 hover:underline"
                  >
                    View privacy policy
                  </a>
                ) : null}
              </p>
            </li>
          ))}
        </ul>
      </section>

      <section className="rounded-lg border border-line bg-surface p-6 shadow-soft">
        <h2 className="flex items-center gap-2 font-serif text-xl font-semibold text-ink">
          <Globe2 className="size-5 text-leaf-700" aria-hidden="true" />
          <span>International Transfers</span>
        </h2>
        <p className="mt-2">
          Servyn pins core application hosting and database storage to UK/EU regions where
          available. Where a supplier processes information outside the UK (mainly in the United
          States), we protect it with a safeguard approved under UK law: the UK Extension to the
          EU-US Data Privacy Framework where certified, the UK International Data Transfer Agreement
          (IDTA), the UK Addendum to the EU Standard Contractual Clauses, or a UK adequacy
          regulation for the destination country.
        </p>
        <p className="mt-3 text-xs text-mut">
          You can ask for details of the safeguard used for any supplier by emailing{" "}
          <a
            href={`mailto:${COMPANY_LEGAL.privacyEmail}`}
            className="font-semibold text-leaf-700 hover:underline"
          >
            {COMPANY_LEGAL.privacyEmail}
          </a>
          . See our full{" "}
          <Link href="/privacy" className="font-semibold text-leaf-700 hover:underline">
            Privacy Notice
          </Link>{" "}
          for retention periods and UK GDPR rights.
        </p>
      </section>
    </LegalPageShell>
  );
}
