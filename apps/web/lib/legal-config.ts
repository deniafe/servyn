export interface SubprocessorEntry {
  readonly name: string;
  readonly purpose: string;
  readonly location: string;
  readonly safeguard: string;
  readonly status: "active" | "pending_selection";
}

export interface IndependentControllerEntry {
  readonly name: string;
  readonly role: string;
  readonly notes: string;
  readonly privacyUrl?: string;
}

const icoNumberEnv = process.env["NEXT_PUBLIC_SERVYN_ICO_NUMBER"]?.trim() || null;
const privacyEmailEnv =
  process.env["NEXT_PUBLIC_SERVYN_PRIVACY_EMAIL"]?.trim() || "hello@servyn.net";
const effectiveDateEnv =
  process.env["NEXT_PUBLIC_SERVYN_LEGAL_EFFECTIVE_DATE"]?.trim() || "Pending final legal review";
const posthogKeyEnv = process.env["NEXT_PUBLIC_POSTHOG_KEY"]?.trim() || null;

export const COMPANY_LEGAL = {
  legalName: "SERVYN LTD",
  tradingName: "Servyn",
  companyNumber: "17603157",
  incorporationDate: "26 November 2026",
  jurisdiction: "England and Wales",
  registeredOffice: "5 Queens Chambers, John Dalton Street, Manchester, M2 6ET",
  siteDomain: "servyn.net",
  contactEmail: "hello@servyn.net",
  privacyEmail: privacyEmailEnv,
  icoNumber: icoNumberEnv,
  icoDisplay: icoNumberEnv ? `ICO Reg. ${icoNumberEnv}` : "ICO registration pending",
  vatStatusText: "SERVYN LTD is not currently registered for VAT.",
  adrStatusText: "We do not currently use an alternative dispute resolution provider.",
  documentVersion: "1.0",
  effectiveDate: effectiveDateEnv,
  lastUpdatedDate: "27 November 2026",
  isDraftPendingLegalReview: process.env["NEXT_PUBLIC_SERVYN_LEGAL_FINALIZED"] !== "true",
  slas: {
    disputeAckDays: 1,
    disputeDecisionDays: 10,
    refundProcessDays: 5,
    vendorComplaintAckDays: 2,
    vendorComplaintDecisionDays: 15,
    userComplaintAckDays: 2,
    userComplaintResolveDays: 14,
    vendorLiabilityCapGbp: 500,
  },
  mapTileProvider: "OpenStreetMap contributors (tile.openstreetmap.org)",
  posthogCookieName: posthogKeyEnv ? `ph_${posthogKeyEnv}_posthog` : "ph_[project_key]_posthog",
} as const;

export const SUBPROCESSORS: ReadonlyArray<SubprocessorEntry> = [
  {
    name: "Clerk, Inc.",
    purpose: "Sign-in, multi-factor authentication (MFA), and account security",
    location: "United States",
    safeguard: "UK Extension to EU-US DPF / UK IDTA",
    status: "active",
  },
  {
    name: "Vercel, Inc.",
    purpose: "Website hosting and edge delivery (London lhr1 primary)",
    location: "United Kingdom / EU & US edge",
    safeguard: "UK Extension to EU-US DPF / UK Addendum",
    status: "active",
  },
  {
    name: "Neon, Inc.",
    purpose: "Managed PostgreSQL database hosting listings, bookings, and account records",
    location: "European Union / UK region",
    safeguard: "UK Addendum to EU SCCs",
    status: "active",
  },
  {
    name: "Cloudflare, Inc.",
    purpose: "Object storage (R2), bot protection (Turnstile), DNS, and WAF",
    location: "UK / EU & global edge",
    safeguard: "UK Extension to EU-US DPF / UK Addendum",
    status: "active",
  },
  {
    name: "Upstash, Inc.",
    purpose: "Rate limiting and ephemeral cache",
    location: "European Union",
    safeguard: "UK Addendum to EU SCCs",
    status: "active",
  },
  {
    name: "Inngest, Inc.",
    purpose: "Background jobs and scheduled workflow execution",
    location: "United States / EU",
    safeguard: "UK Addendum to EU SCCs",
    status: "active",
  },
  {
    name: "PostHog (EU Cloud)",
    purpose: "Product analytics — runs only with explicit cookie consent",
    location: "European Union",
    safeguard: "UK adequacy (EEA)",
    status: "active",
  },
  {
    name: "Functional Software, Inc. (Sentry)",
    purpose: "Application error and performance monitoring with PII redaction",
    location: "European Union / United States",
    safeguard: "UK Extension to EU-US DPF / UK Addendum",
    status: "active",
  },
  {
    name: "Resend",
    purpose: "Transactional booking, account, and security emails",
    location: "United States / EU",
    safeguard: "UK Addendum to EU SCCs",
    status: "active",
  },
  {
    name: "OpenStreetMap contributors",
    purpose: "Interactive service area map tiles — runs only with consent or explicit user action",
    location: "European Union / Global CDN",
    safeguard: "Consent-gated; IP address only",
    status: "active",
  },
  {
    name: "Identity verification provider",
    purpose: "Vendor identity document checks — selected prior to live vendor verification (U20)",
    location: "UK / EU (to be confirmed)",
    safeguard: "UK GDPR Art. 28 DPA",
    status: "pending_selection",
  },
  {
    name: "AI provider (AI Match)",
    purpose:
      "Ranked search suggestions using search text and public listing fields only; no model training — selected in U10",
    location: "UK / EU / US (to be confirmed)",
    safeguard: "UK GDPR Art. 28 DPA + zero-training terms",
    status: "pending_selection",
  },
];

export const INDEPENDENT_CONTROLLERS: ReadonlyArray<IndependentControllerEntry> = [
  {
    name: "Stripe",
    role: "Payment processing, protected-payment holding, and vendor Connect KYC",
    notes: "Acts as an independent controller for fraud prevention and regulatory compliance.",
    privacyUrl: "https://stripe.com/gb/privacy",
  },
  {
    name: "Google",
    role: "Sign-in via Continue with Google",
    notes: "Processes sign-in requests under Google's own privacy policy.",
  },
  {
    name: "Professional advisers",
    role: "Accountants, lawyers, and insurers",
    notes: "Bound by professional confidentiality and statutory obligations.",
  },
  {
    name: "Statutory & safeguarding authorities",
    role: "HMRC, police, Ofsted, Local Authority Designated Officer (LADO), and UK courts",
    notes: "Where required by law or where someone may be at risk.",
  },
];

export const LEGAL_LINKS = [
  { label: "Company details", href: "/company" },
  { label: "Data sharing", href: "/data-sharing" },
  { label: "Terms of Service", href: "/terms" },
  { label: "Privacy Notice", href: "/privacy" },
  { label: "Cookie Policy", href: "/cookies" },
  { label: "Cancellation & Refunds", href: "/refunds" },
] as const;
