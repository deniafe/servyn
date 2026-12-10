import type * as React from "react";
import Link from "next/link";
import { SiteFooter } from "@/components/home/SiteFooter";
import { SiteHeader } from "@/components/home/SiteHeader";
import { COMPANY_LEGAL, LEGAL_LINKS } from "@/lib/legal-config";

export interface LegalPageShellProps {
  eyebrow: string;
  title: string;
  subtitle: string;
  activePath: (typeof LEGAL_LINKS)[number]["href"];
  version?: string;
  lastUpdated?: string;
  effectiveDate?: string;
  showDraftNotice?: boolean;
  children: React.ReactNode;
}

export function LegalPageShell({
  eyebrow,
  title,
  subtitle,
  activePath,
  version = COMPANY_LEGAL.documentVersion,
  lastUpdated = COMPANY_LEGAL.lastUpdatedDate,
  effectiveDate = COMPANY_LEGAL.effectiveDate,
  showDraftNotice = COMPANY_LEGAL.isDraftPendingLegalReview,
  children,
}: LegalPageShellProps) {
  return (
    <div className="flex min-h-screen flex-col bg-cream text-ink">
      <SiteHeader />
      <main className="flex-1 pt-[var(--sv-hdr-h)]">
        <section className="bg-leaf-900 py-12 text-cream">
          <div className="mx-auto max-w-[920px] px-6 lg:px-8">
            <span className="inline-block rounded-full bg-gold-200 px-3 py-1 text-[11.5px] font-bold text-gold-ink">
              {eyebrow}
            </span>
            <h1 className="mt-3 font-serif text-3xl font-medium sm:text-4xl">{title}</h1>
            <p className="mt-2 max-w-[65ch] text-sm text-cream-75">{subtitle}</p>
            <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-cream-60">
              <span>Version {version}</span>
              <span>Effective: {effectiveDate}</span>
              <span>Last updated: {lastUpdated}</span>
            </div>
          </div>
        </section>

        <nav aria-label="Legal and company pages" className="border-b border-line bg-surface">
          <div className="mx-auto flex max-w-[920px] flex-wrap items-center gap-2 px-6 py-3 lg:px-8">
            {LEGAL_LINKS.map((item) => {
              const isActive = item.href === activePath;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={isActive ? "page" : undefined}
                  className={
                    isActive
                      ? "rounded-full bg-leaf-900 px-3 py-1 text-xs font-semibold text-cream"
                      : "rounded-full bg-surface-2 px-3 py-1 text-xs font-medium text-ink-2 transition-colors hover:bg-leaf-50 hover:text-leaf-900"
                  }
                >
                  {item.label}
                </Link>
              );
            })}
          </div>
        </nav>

        <div className="mx-auto max-w-[920px] space-y-6 px-6 py-10 text-sm leading-relaxed text-ink-2 lg:px-8">
          {showDraftNotice ? (
            <div
              role="note"
              className="rounded-md border border-gold-300 bg-gold-50 p-4 text-xs leading-relaxed text-ink-2"
            >
              <strong className="font-semibold text-ink">
                Version {version} draft — pending final legal review:
              </strong>{" "}
              This policy is published for transparency while {COMPANY_LEGAL.legalName} completes
              ICO registration and final UK solicitor review before live payments launch.
            </div>
          ) : null}
          {children}
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
