import type { Metadata } from "next";
import Link from "next/link";
import { CookiePreferencesTrigger } from "@/components/home/CookiePreferencesTrigger";
import { LegalPageShell } from "@/components/legal/LegalPageShell";
import { CONSENT_COOKIE_NAME } from "@/lib/consent";
import { COMPANY_LEGAL } from "@/lib/legal-config";

export const metadata: Metadata = {
  title: "Cookie Policy — Servyn",
  description:
    "Which cookies and similar technologies Servyn uses, why, for how long, and how to change your choices.",
};

const STRICTLY_NECESSARY_COOKIES = [
  {
    name: "__session",
    provider: `Clerk (${COMPANY_LEGAL.siteDomain})`,
    purpose: "Short-lived sign-in token that proves you are signed in on each request",
    duration: "Token valid ~60 seconds; renewed while active",
    type: "First party",
  },
  {
    name: "__client_uat / __client_uat_[suffix]",
    provider: `Clerk (${COMPANY_LEGAL.siteDomain})`,
    purpose:
      "Records when your sign-in last changed so the site knows whether to refresh your session",
    duration: "Up to 10 years (browser-capped ~400 days); cleared on sign-out",
    type: "First party",
  },
  {
    name: "__client",
    provider: `Clerk (clerk.${COMPANY_LEGAL.siteDomain})`,
    purpose: "Secure, long-lived cookie used to issue new session tokens",
    duration: "Matches Clerk session lifetime",
    type: "First party (subdomain)",
  },
  {
    name: "__stripe_mid",
    provider: "Stripe (checkout & payout flows only)",
    purpose: "Fraud prevention for card payments — loaded only when opening checkout or payout UI",
    duration: "1 year",
    type: "Third party",
  },
  {
    name: "__stripe_sid",
    provider: "Stripe (checkout & payout flows only)",
    purpose: "Fraud prevention for card payments — loaded only when opening checkout or payout UI",
    duration: "30 minutes",
    type: "Third party",
  },
  {
    name: CONSENT_COOKIE_NAME,
    provider: "Servyn",
    purpose: "Remembers your cookie consent choices",
    duration: "12 months",
    type: "First party",
  },
] as const;

export default function CookiesPage() {
  return (
    <LegalPageShell
      eyebrow="UK PECR Compliance"
      title="Cookie Policy"
      subtitle="Which cookies and similar technologies Servyn uses, why, for how long, and how to change your choices."
      activePath="/cookies"
    >
      <section className="rounded-lg border border-line bg-surface p-6 shadow-soft space-y-2">
        <h2 className="font-serif text-xl font-semibold text-ink">1. About this policy</h2>
        <p>
          This policy explains how {COMPANY_LEGAL.legalName} (company number{" "}
          {COMPANY_LEGAL.companyNumber}, {COMPANY_LEGAL.registeredOffice}) uses cookies and similar
          technologies on {COMPANY_LEGAL.siteDomain} and our apps. It sits alongside our{" "}
          <Link href="/privacy" className="font-semibold text-leaf-700 hover:underline">
            Privacy Notice
          </Link>
          .
        </p>
        <p>
          The Privacy and Electronic Communications Regulations 2003 (PECR) require your consent
          before we store or read information on your device, unless it is strictly necessary to
          provide a service you have asked for. Where cookies involve personal information, UK GDPR
          also applies.
        </p>
      </section>

      <section className="rounded-lg border border-line bg-surface p-6 shadow-soft space-y-2">
        <h2 className="font-serif text-xl font-semibold text-ink">
          2. What cookies and similar technologies are
        </h2>
        <p>
          A cookie is a small text file a website saves in your browser. Local storage and session
          storage work in a similar way to remember your session or cookie choices.
        </p>
        <ul className="list-disc space-y-1 pl-5">
          <li>
            <strong>First-party cookies</strong> are set by Servyn.{" "}
            <strong>Third-party cookies</strong> are set by another company&apos;s service used on
            our site.
          </li>
          <li>
            <strong>Session cookies</strong> are deleted when you close your browser.{" "}
            <strong>Persistent cookies</strong> stay for the period shown below or until you delete
            them.
          </li>
        </ul>
      </section>

      <section className="rounded-lg border border-line bg-surface p-6 shadow-soft space-y-3">
        <h2 className="font-serif text-xl font-semibold text-ink">3. Your choices</h2>
        <p>
          When you first visit Servyn, a banner asks whether you accept optional cookies. You can
          choose <strong>Accept</strong>, <strong>Essential only</strong> or{" "}
          <strong>Preferences</strong> to decide by category with equal prominence. Optional cookies
          are off until you switch them on.
        </p>
        <p>
          You can change your mind at any time by selecting <strong>Cookie preferences</strong> in
          the footer or below. We keep a record of your choice for 12 months, then ask again.
        </p>
        <div className="inline-flex rounded-full bg-leaf-900 px-4 py-2 text-xs text-cream">
          <CookiePreferencesTrigger />
        </div>
      </section>

      <section className="rounded-lg border border-line bg-surface p-6 shadow-soft space-y-5">
        <h2 className="font-serif text-xl font-semibold text-ink">4. The cookies we use</h2>

        <div>
          <h3 className="font-semibold text-ink">4.1 Strictly necessary</h3>
          <p className="mt-1 text-xs text-mut">
            Needed for Servyn to work and keep you safe. They do not need consent.
          </p>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-line bg-surface-2 text-ink">
                  <th className="px-3 py-2 font-semibold">Name</th>
                  <th className="px-3 py-2 font-semibold">Provider</th>
                  <th className="px-3 py-2 font-semibold">Purpose</th>
                  <th className="px-3 py-2 font-semibold">Duration</th>
                  <th className="px-3 py-2 font-semibold">Type</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {STRICTLY_NECESSARY_COOKIES.map((cookie) => (
                  <tr key={cookie.name} className="align-top">
                    <td className="px-3 py-2.5 font-medium text-ink">{cookie.name}</td>
                    <td className="px-3 py-2.5 text-ink-2">{cookie.provider}</td>
                    <td className="px-3 py-2.5 text-ink-2">{cookie.purpose}</td>
                    <td className="px-3 py-2.5 text-ink-2">{cookie.duration}</td>
                    <td className="px-3 py-2.5 text-ink-2">{cookie.type}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-2 text-xs text-mut">
            Clerk also uses browser local storage items beginning{" "}
            <span className="font-semibold text-ink">__clerk_</span> to support sign-in and bot
            protection. These are strictly necessary and cleared when you sign out.
          </p>
        </div>

        <div>
          <h3 className="font-semibold text-ink">4.2 Analytics (optional)</h3>
          <p className="mt-1">
            These help us understand which pages are used and where people get stuck, so we can
            improve Servyn. They run only if you accept analytics cookies.
          </p>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-line bg-surface-2 text-ink">
                  <th className="px-3 py-2 font-semibold">Name</th>
                  <th className="px-3 py-2 font-semibold">Provider</th>
                  <th className="px-3 py-2 font-semibold">Purpose</th>
                  <th className="px-3 py-2 font-semibold">Duration</th>
                  <th className="px-3 py-2 font-semibold">Type</th>
                </tr>
              </thead>
              <tbody>
                <tr className="align-top">
                  <td className="px-3 py-2.5 font-medium text-ink">
                    {COMPANY_LEGAL.posthogCookieName}
                  </td>
                  <td className="px-3 py-2.5 text-ink-2">PostHog (EU Cloud)</td>
                  <td className="px-3 py-2.5 text-ink-2">
                    Counts visits and distinguishes visitors so we can measure how features are used
                  </td>
                  <td className="px-3 py-2.5 text-ink-2">1 year</td>
                  <td className="px-3 py-2.5 text-ink-2">First party, data processed in the EU</td>
                </tr>
              </tbody>
            </table>
          </div>
          <p className="mt-2 text-xs text-mut">
            We configure PostHog not to record text you type in forms, not to capture payment pages,
            and to mask personal information in any session recording.
          </p>
        </div>

        <div>
          <h3 className="font-semibold text-ink">4.3 Maps (optional)</h3>
          <p className="mt-1">
            Interactive service area maps load images from {COMPANY_LEGAL.mapTileProvider}. Loading
            them sends your IP address to that provider. We load maps only after you accept map
            content in Cookie preferences, or when you explicitly choose to open a map. Until then
            you see a static outline.
          </p>
        </div>

        <div>
          <h3 className="font-semibold text-ink">4.4 Marketing</h3>
          <p className="mt-1">
            Servyn does not currently use advertising or marketing cookies. If that changes, we will
            update this policy and ask for your consent before setting any.
          </p>
        </div>
      </section>

      <section className="rounded-lg border border-line bg-surface p-6 shadow-soft space-y-4">
        <div>
          <h2 className="font-serif text-xl font-semibold text-ink">
            5. Cookies set by other websites
          </h2>
          <p className="mt-1">
            When you choose Continue with Google, Google may set its own cookies on google.com under
            Google&apos;s policies. Links to vendors&apos; own websites or social media are governed
            by those sites&apos; policies.
          </p>
        </div>
        <div>
          <h2 className="font-serif text-xl font-semibold text-ink">6. Changes to this policy</h2>
          <p className="mt-1">
            We review this policy whenever we add or remove a service that sets cookies. If a change
            means we need new consent, we will show the banner again.
          </p>
        </div>
        <div>
          <h2 className="font-serif text-xl font-semibold text-ink">7. Contact</h2>
          <p className="mt-1">
            Questions about cookies:{" "}
            <a
              href={`mailto:${COMPANY_LEGAL.privacyEmail}`}
              className="font-semibold text-leaf-700 hover:underline"
            >
              {COMPANY_LEGAL.privacyEmail}
            </a>
            , or write to Data Protection, {COMPANY_LEGAL.legalName},{" "}
            {COMPANY_LEGAL.registeredOffice}. You can complain to the Information
            Commissioner&apos;s Office at ico.org.uk or on 0303 123 1113.
          </p>
        </div>
      </section>
    </LegalPageShell>
  );
}
