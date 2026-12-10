import type { Metadata } from "next";
import Link from "next/link";
import { LegalPageShell } from "@/components/legal/LegalPageShell";
import { COMPANY_LEGAL, INDEPENDENT_CONTROLLERS, SUBPROCESSORS } from "@/lib/legal-config";

export const metadata: Metadata = {
  title: "Privacy Notice — Servyn",
  description:
    "How SERVYN LTD collects, uses, shares and protects personal information, and the rights you have under UK data protection law.",
};

const LAWFUL_BASES = [
  {
    purpose: "Create and manage your account; sign you in",
    info: "Account details, device information",
    basis: "Contract (Art 6(1)(b))",
  },
  {
    purpose: "Publish vendor profiles and listings; show search results",
    info: "Vendor profile and listings, approximate area",
    basis: "Contract",
  },
  {
    purpose: "Take bookings and orders; send confirmations, reminders and invoices",
    info: "Bookings, account details, messages",
    basis: "Contract",
  },
  {
    purpose: "Let customers and vendors message each other",
    info: "Messages, account details",
    basis: "Contract",
  },
  {
    purpose: "Take payments, hold them through protected payment, pay vendors, issue refunds",
    info: "Bookings, payment records",
    basis: "Contract; legal obligation (Art 6(1)(c)) for financial records",
  },
  {
    purpose: "Verify vendor identity and business details",
    info: "Verification information",
    basis: "Legitimate interests (Art 6(1)(f)): keeping the marketplace safe and preventing fraud",
  },
  {
    purpose: "Check DBS and Ofsted status for childcare and similar roles",
    info: "Verification information, criminal offence data",
    basis:
      "Legitimate interests and, for DBS Update Service checks, the vendor's consent; Art 10 with DPA 2018 Sch 1 para 18",
  },
  {
    purpose: "Handle disputes, refunds and complaints between users",
    info: "Bookings, messages, dispute evidence",
    basis: "Contract; legitimate interests in resolving disputes fairly; legal claims",
  },
  {
    purpose: "Collect and publish reviews; moderate them",
    info: "Reviews, booking records",
    basis: "Legitimate interests: honest reviews; legal obligation not to publish fake reviews",
  },
  {
    purpose: "Detect and prevent fraud, abuse, spam and security threats",
    info: "Device information, IP address, account activity, flagged messages",
    basis: "Legitimate interests; legal obligation where we must report",
  },
  {
    purpose: "Moderate community posts and act on reports of illegal or harmful content",
    info: "Community posts, reports",
    basis:
      "Legitimate interests; legal obligation under the Online Safety Act 2023 where it applies",
  },
  {
    purpose: "AI Match: suggest suitable providers for your search",
    info: "Your search text and public listing fields only",
    basis: "Legitimate interests: helping you find the right provider quickly",
  },
  {
    purpose: "Answer support enquiries",
    info: "Support messages, account and booking records",
    basis: "Legitimate interests; contract where it concerns your booking",
  },
  {
    purpose: "Send service messages (booking updates, security alerts, changes to terms)",
    info: "Account details",
    basis: "Contract; legitimate interests",
  },
  {
    purpose: "Send marketing emails to customers",
    info: "Name, email, booking history",
    basis:
      "Consent, or for existing customers the soft opt-in under regulation 22 PECR, always with an unsubscribe link",
  },
  {
    purpose: "Measure how the site is used (PostHog analytics)",
    info: "Usage data, cookies",
    basis: "Consent (PECR regulation 6 and Art 6(1)(a))",
  },
  {
    purpose: "Keep accounts and records; meet tax, company and platform reporting duties",
    info: "Payment records, vendor details",
    basis: "Legal obligation, including HMRC digital platform reporting rules",
  },
  {
    purpose:
      "Respond to lawful requests from police, regulators, courts or safeguarding authorities",
    info: "Any relevant information",
    basis:
      "Legal obligation; vital interests (Art 6(1)(d)) in an emergency; legitimate interests in protecting people",
  },
] as const;

const RETENTION_SCHEDULE = [
  {
    info: "Customer and vendor accounts",
    duration:
      "While the account is open. Deleted or anonymised within 90 days of closure, except the records below.",
    why: "To provide the service",
  },
  {
    info: "Booking, order, invoice and payment records",
    duration: "6 years from the end of the financial year in which the transaction took place",
    why: "Companies Act 2006 and HMRC record-keeping duties",
  },
  {
    info: "Messages between users",
    duration:
      "2 years after the last booking between those users, or 6 years if linked to a dispute or complaint",
    why: "Dispute handling and safety",
  },
  {
    info: "Dispute and complaint files",
    duration: "6 years after the matter closes",
    why: "Limitation Act 1980 time limits for legal claims",
  },
  {
    info: "Identity document images",
    duration:
      "Deleted within 30 days of the check being completed. We keep the result and the date.",
    why: "Data minimisation",
  },
  {
    info: "DBS check records (number, date, level, outcome)",
    duration:
      "While the vendor is active, plus 6 months. Longer only if needed for a safeguarding investigation.",
    why: "Safeguarding",
  },
  {
    info: "Other vendor verification records",
    duration: "While the vendor is active, plus 2 years",
    why: "Trust and safety; defending claims",
  },
  {
    info: "Unsuccessful vendor applications",
    duration: "6 months from our decision",
    why: "To answer questions about the decision",
  },
  {
    info: "Published reviews",
    duration:
      "While the vendor's listing is live. If you close your account, your review stays but is shown as from 'Former customer'.",
    why: "Honest information for customers",
  },
  {
    info: "Community posts",
    duration: "Until you delete them or close your account",
    why: "To provide the service",
  },
  {
    info: "Support enquiries",
    duration: "2 years after the enquiry closes",
    why: "Service quality",
  },
  {
    info: "Marketing preferences and unsubscribe records",
    duration:
      "Until you withdraw consent, then a suppression record indefinitely so we do not contact you again",
    why: "PECR compliance",
  },
  {
    info: "Analytics data (PostHog) & Cookie consent record",
    duration: "12 months",
    why: "Service improvement & proof of consent",
  },
  {
    info: "Security and access logs",
    duration: "90 days, or longer if needed to investigate an incident",
    why: "Security",
  },
  {
    info: "HMRC platform reporting data for vendors",
    duration: "6 years",
    why: "Legal obligation",
  },
] as const;

const UK_GDPR_RIGHTS = [
  { right: "Access", meaning: "Ask for a copy of the personal information we hold about you." },
  { right: "Rectification", meaning: "Ask us to correct inaccurate or incomplete information." },
  {
    right: "Erasure",
    meaning:
      "Ask us to delete your information where we no longer need it or you withdraw consent. We may need to keep some records for legal reasons.",
  },
  {
    right: "Restriction",
    meaning: "Ask us to pause using your information while a concern is looked into.",
  },
  {
    right: "Data portability",
    meaning:
      "Receive information you gave us in a commonly used, machine-readable format, or have it sent to another organisation. Vendors can export their account data from the dashboard.",
  },
  {
    right: "Objection",
    meaning:
      "Object to processing based on legitimate interests. You can always object to direct marketing, and we will stop.",
  },
  {
    right: "Withdraw consent",
    meaning:
      "Where we rely on consent, withdraw it at any time, for example through Cookie preferences or an unsubscribe link. This does not affect processing before you withdrew.",
  },
  {
    right: "Automated decisions",
    meaning: "Ask for a person to review any decision made about you by automated means.",
  },
  { right: "Complain", meaning: "Complain to us and to the ICO (see section 12)." },
] as const;

export default function PrivacyPolicyPage() {
  return (
    <LegalPageShell
      eyebrow="UK GDPR & PECR"
      title="Privacy Notice"
      subtitle="How Servyn collects, uses, shares and protects personal information, and the rights you have under UK data protection law."
      activePath="/privacy"
    >
      <section className="rounded-lg border border-line bg-surface p-6 shadow-soft space-y-3">
        <h2 className="font-serif text-xl font-semibold text-ink">1. Who we are</h2>
        <p>
          Servyn is a UK online marketplace that helps people find, book and pay for trusted local
          services, and buy African and Caribbean products, from independent providers. Servyn is
          operated by {COMPANY_LEGAL.legalName} (company number {COMPANY_LEGAL.companyNumber}),
          registered in {COMPANY_LEGAL.jurisdiction}, registered office{" "}
          {COMPANY_LEGAL.registeredOffice}.
        </p>
        <p>
          For the purposes of the UK General Data Protection Regulation (UK GDPR) and the Data
          Protection Act 2018, {COMPANY_LEGAL.legalName} is the controller of the personal
          information described in this notice. ICO status: {COMPANY_LEGAL.icoDisplay}.
        </p>
        <p>
          Contact for anything in this notice:{" "}
          <a
            href={`mailto:${COMPANY_LEGAL.privacyEmail}`}
            className="font-semibold text-leaf-700 hover:underline"
          >
            {COMPANY_LEGAL.privacyEmail}
          </a>
          , or write to Data Protection, {COMPANY_LEGAL.legalName}, {COMPANY_LEGAL.registeredOffice}
          . We have not appointed a statutory Data Protection Officer because we are not required
          to.
        </p>
      </section>

      <section className="rounded-lg border border-line bg-surface p-6 shadow-soft space-y-3">
        <h2 className="font-serif text-xl font-semibold text-ink">2. What this notice covers</h2>
        <p>
          This notice applies to everyone we handle through {COMPANY_LEGAL.siteDomain}, our apps and
          our support channels, including customers, vendors (service providers and market sellers,
          including sole traders and staff), visitors without an account, and other contacts (such
          as people named in a childcare booking).
        </p>
        <p>
          Servyn is built for the Afro-Caribbean and wider multicultural community. That is who we
          serve; it does not mean we collect or infer anyone&apos;s ethnicity, nationality or
          religion. We do not ask for this information and do not use it to profile anyone.
        </p>
      </section>

      <section className="rounded-lg border border-line bg-surface p-6 shadow-soft">
        <h2 className="font-serif text-xl font-semibold text-ink">3. Our commitments</h2>
        <ul className="mt-3 list-disc space-y-1.5 pl-5">
          <li>We collect only what we need to run a safe, fair marketplace.</li>
          <li>We never sell your personal information.</li>
          <li>
            A vendor&apos;s home address is never shown publicly. Customers see an approximate area
            until a booking is confirmed.
          </li>
          <li>
            Card details are handled by Stripe. Servyn never sees or stores your full card number.
          </li>
          <li>Analytics run only if you say yes.</li>
          <li>
            Reviews come only from completed bookings, and we do not edit or hide genuine negative
            reviews.
          </li>
        </ul>
      </section>

      <section className="rounded-lg border border-line bg-surface p-6 shadow-soft space-y-4">
        <h2 className="font-serif text-xl font-semibold text-ink">4. Information we collect</h2>
        <div>
          <h3 className="font-semibold text-ink">4.1 Information you give us</h3>
          <ul className="mt-2 list-disc space-y-1.5 pl-5">
            <li>
              <strong>Account details:</strong> Name, email address and profile photo from Google
              when you sign in; phone number if you add one; account role contexts (customer,
              service vendor, product seller).
            </li>
            <li>
              <strong>Vendor profile and listings:</strong> Business or trading name, services and
              prices, product details, photos, portfolio images, availability, service area, and
              where services are delivered (kept private until a booking is confirmed).
            </li>
            <li>
              <strong>Verification information (vendors):</strong> Proof of identity, proof of
              address, business registration details, insurance certificates, food hygiene
              registration, Ofsted registration (URN), first aid and other certificates, and DBS
              certificate details for childcare and other regulated roles.
            </li>
            <li>
              <strong>Bookings, orders, messages, reviews &amp; payments:</strong> What you booked
              or bought, dates/times, delivery address, booking notes, chat messages, dispute
              evidence, star ratings, payment status, refunds and payout records.
            </li>
          </ul>
        </div>
        <div>
          <h3 className="font-semibold text-ink">4.2 Information collected automatically</h3>
          <p className="mt-1">
            Device and browser type, operating system, screen size, IP address (for security, fraud
            prevention and general region), and—only with your consent—pages viewed and feature
            usage via PostHog EU.
          </p>
        </div>
        <div>
          <h3 className="font-semibold text-ink">4.3 Information from other sources</h3>
          <p className="mt-1">
            Google (sign-in), Stripe (payment, refund and Connect KYC status), identity verification
            provider, DBS Update Service and Ofsted register (with consent), other users (reviews,
            reports, messages), and public sources (Companies House, Food Standards Agency).
          </p>
        </div>
        <div>
          <h3 className="font-semibold text-ink">4.4 Sensitive information</h3>
          <ul className="mt-2 list-disc space-y-1.5 pl-5">
            <li>
              <strong>Criminal offence data:</strong> For childcare, home services and other roles
              involving vulnerable people or access to homes, we may check a vendor&apos;s DBS
              status under Article 10 UK GDPR and DPA 2018 Schedule 1, Part 2, paragraph 18. We
              record only the certificate number, issue date, level of check, Update Service status
              and our decision; we do not keep a copy of the certificate content.
            </li>
            <li>
              <strong>Health information:</strong> We do not ask for health information. Where you
              choose to add booking notes (e.g. a food allergy or scalp condition), we process it
              with your explicit consent (Article 9(2)(a)) solely so the vendor can provide the
              service safely.
            </li>
            <li>
              <strong>Children&apos;s information:</strong> Servyn accounts are for adults 18+.
              Parents or carers booking childcare may give a child&apos;s first name, age and care
              needs, used only to deliver that booking.
            </li>
          </ul>
        </div>
      </section>

      <section className="rounded-lg border border-line bg-surface p-6 shadow-soft">
        <h2 className="font-serif text-xl font-semibold text-ink">
          5. How we use your information and our lawful bases
        </h2>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs sm:text-sm">
            <thead>
              <tr className="border-b border-line bg-surface-2 text-ink">
                <th className="px-3 py-2.5 font-semibold">Purpose</th>
                <th className="px-3 py-2.5 font-semibold">Information used</th>
                <th className="px-3 py-2.5 font-semibold">Lawful basis</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {LAWFUL_BASES.map((row) => (
                <tr key={row.purpose} className="align-top">
                  <td className="px-3 py-2.5 font-medium text-ink">{row.purpose}</td>
                  <td className="px-3 py-2.5 text-ink-2">{row.info}</td>
                  <td className="px-3 py-2.5 text-ink-2">{row.basis}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="rounded-lg border border-line bg-surface p-6 shadow-soft space-y-2">
        <h2 className="font-serif text-xl font-semibold text-ink">
          6. AI Match and automated decisions
        </h2>
        <p>
          AI Match helps you find providers by reading your search and comparing it with public
          information in listings. It does not use your messages, payment details or contact
          details. Its suggestions are ranked recommendations; you always choose who to book.
        </p>
        <p>
          We do not make decisions about you based solely on automated processing that have legal or
          similarly significant effects. Search text sent to the AI provider (when AI Match is
          enabled) is not used to train its models under our agreement with it.
        </p>
      </section>

      <section className="rounded-lg border border-line bg-surface p-6 shadow-soft space-y-4">
        <h2 className="font-serif text-xl font-semibold text-ink">
          7. Who can see your information
        </h2>
        <p>
          Anyone can see a vendor&apos;s public profile (trading name, photos, services, prices,
          approximate area, ratings, reviews and verification badges). When you book, the vendor
          sees your name, booking details and notes (plus your address for home visits/deliveries),
          and once confirmed you see the vendor&apos;s exact service address. Vendors who receive
          customer information become independent controllers of it.
        </p>
        <p>
          For transfer safeguards and live status details, see our{" "}
          <Link href="/data-sharing" className="font-semibold text-leaf-700 hover:underline">
            Data Sharing &amp; Subprocessors page
          </Link>
          .
        </p>

        <div>
          <h3 className="font-semibold text-ink">7.2 Service providers who work for us</h3>
          <p className="mt-1 text-xs text-mut">
            These suppliers process information on our instructions under written contracts that
            meet UK GDPR Article 28.
          </p>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-line bg-surface-2 text-ink">
                  <th className="px-3 py-2 font-semibold">Supplier</th>
                  <th className="px-3 py-2 font-semibold">What they do</th>
                  <th className="px-3 py-2 font-semibold">Where data is processed</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {SUBPROCESSORS.map((supplier) => (
                  <tr key={supplier.name} className="align-top">
                    <td className="px-3 py-2.5 font-medium text-ink">{supplier.name}</td>
                    <td className="px-3 py-2.5 text-ink-2">{supplier.purpose}</td>
                    <td className="px-3 py-2.5 text-ink-2">{supplier.location}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div>
          <h3 className="font-semibold text-ink">7.3 Independent controllers</h3>
          <ul className="mt-2 list-disc space-y-1.5 pl-5 text-xs sm:text-sm">
            {INDEPENDENT_CONTROLLERS.map((controller) => (
              <li key={controller.name}>
                <strong className="text-ink">{controller.name}:</strong> {controller.role}.{" "}
                {controller.notes}{" "}
                {controller.privacyUrl ? (
                  <a
                    href={controller.privacyUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-semibold text-leaf-700 hover:underline"
                  >
                    Privacy policy
                  </a>
                ) : null}
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="rounded-lg border border-line bg-surface p-6 shadow-soft space-y-2">
        <h2 className="font-serif text-xl font-semibold text-ink">8. International transfers</h2>
        <p>
          Some suppliers process information outside the UK, mainly in the United States. When they
          do, we protect it with one of the safeguards UK law allows: the UK Extension to the EU-US
          Data Privacy Framework where certified, the UK International Data Transfer Agreement, the
          UK Addendum to the EU Standard Contractual Clauses, or a UK adequacy regulation.
        </p>
      </section>

      <section className="rounded-lg border border-line bg-surface p-6 shadow-soft">
        <h2 className="font-serif text-xl font-semibold text-ink">
          9. How long we keep information
        </h2>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs sm:text-sm">
            <thead>
              <tr className="border-b border-line bg-surface-2 text-ink">
                <th className="px-3 py-2.5 font-semibold">Information</th>
                <th className="px-3 py-2.5 font-semibold">How long we keep it</th>
                <th className="px-3 py-2.5 font-semibold">Why</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {RETENTION_SCHEDULE.map((row) => (
                <tr key={row.info} className="align-top">
                  <td className="px-3 py-2.5 font-medium text-ink">{row.info}</td>
                  <td className="px-3 py-2.5 text-ink-2">{row.duration}</td>
                  <td className="px-3 py-2.5 text-ink-2">{row.why}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="rounded-lg border border-line bg-surface p-6 shadow-soft">
        <h2 className="font-serif text-xl font-semibold text-ink">
          10. How we protect your information
        </h2>
        <ul className="mt-3 list-disc space-y-1.5 pl-5">
          <li>All traffic to Servyn is encrypted in transit using HTTPS.</li>
          <li>
            Access to personal information is limited to people who need it for their role, with
            multi-factor authentication on administrative accounts.
          </li>
          <li>Card payments are handled by Stripe, which is certified to PCI DSS Level 1.</li>
          <li>Precise addresses and verification documents are never sent to public web pages.</li>
          <li>
            If a personal data breach is likely to put you at risk, we will report it to the ICO
            within 72 hours and tell you without undue delay if the risk is high.
          </li>
        </ul>
      </section>

      <section className="rounded-lg border border-line bg-surface p-6 shadow-soft">
        <h2 className="font-serif text-xl font-semibold text-ink">11. Your rights</h2>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs sm:text-sm">
            <thead>
              <tr className="border-b border-line bg-surface-2 text-ink">
                <th className="px-3 py-2.5 font-semibold">Right</th>
                <th className="px-3 py-2.5 font-semibold">What it means</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {UK_GDPR_RIGHTS.map((row) => (
                <tr key={row.right} className="align-top">
                  <td className="px-3 py-2.5 font-semibold text-ink">{row.right}</td>
                  <td className="px-3 py-2.5 text-ink-2">{row.meaning}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-3">
          To use any right, email{" "}
          <a
            href={`mailto:${COMPANY_LEGAL.privacyEmail}`}
            className="font-semibold text-leaf-700 hover:underline"
          >
            {COMPANY_LEGAL.privacyEmail}
          </a>{" "}
          or manage your preferences in{" "}
          <Link href="/account" className="font-semibold text-leaf-700 hover:underline">
            Account settings
          </Link>
          . We respond within one month (extendable by up to two months for complex requests).
        </p>
      </section>

      <section className="rounded-lg border border-line bg-surface p-6 shadow-soft space-y-4">
        <div>
          <h2 className="font-serif text-xl font-semibold text-ink">12. Complaints</h2>
          <p className="mt-1">
            Tell us first at {COMPANY_LEGAL.privacyEmail}. We will acknowledge your complaint within
            30 days. You also have the right to complain to the Information Commissioner&apos;s
            Office: ico.org.uk/make-a-complaint, telephone 0303 123 1113, or Wycliffe House, Water
            Lane, Wilmslow, Cheshire, SK9 5AF.
          </p>
        </div>
        <div>
          <h2 className="font-serif text-xl font-semibold text-ink">13. Children</h2>
          <p className="mt-1">
            Servyn is not designed for or aimed at children. You must be 18 or over to create an
            account.
          </p>
        </div>
        <div>
          <h2 className="font-serif text-xl font-semibold text-ink">14. Changes to this notice</h2>
          <p className="mt-1">
            We will update this notice when our services or the law change. If we make a significant
            change, we will tell you by email or a notice on the site before it takes effect.
          </p>
        </div>
        <div>
          <h2 className="font-serif text-xl font-semibold text-ink">15. Contact us</h2>
          <p className="mt-1">
            Email:{" "}
            <a
              href={`mailto:${COMPANY_LEGAL.privacyEmail}`}
              className="font-semibold text-leaf-700 hover:underline"
            >
              {COMPANY_LEGAL.privacyEmail}
            </a>{" "}
            · Post: Data Protection, {COMPANY_LEGAL.legalName}, {COMPANY_LEGAL.registeredOffice} ·
            Company No. {COMPANY_LEGAL.companyNumber} · {COMPANY_LEGAL.icoDisplay}.
          </p>
        </div>
      </section>
    </LegalPageShell>
  );
}
