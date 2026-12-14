# Servyn — Platform Feature Manual & Investor Overview

**Document Purpose:** Complete inventory of all implemented platform capabilities in Servyn as of Phase 4 (`U01`–`U37`, excluding external operational/legal launch sign-offs tracked in `U05`).  
**Target Market:** UK-focused Afro-Caribbean services and African-products marketplace (Manchester launch wedge, expandable nationwide).  
**Last Updated:** 2026-12-14

---

## 1. Executive Overview

**Servyn** is a two-sided UK marketplace connecting customers with trusted Afro-Caribbean service providers (hair & beauty, catering, events, tutoring, childcare, and local trades) alongside an integrated African-products retail and bulk marketplace.

### Core Product Differentiators
- **Unified Single-Account Multi-Role Architecture:** One Clerk account supports `Customer`, `Service Vendor`, `Product Seller`, and `Admin` contexts in our database. Users switch roles seamlessly in the global header without creating separate logins or losing history.
- **Protected Payment State Machines:** Both service bookings (48-hour post-completion auto-release) and product orders (7-day post-delivery auto-release) use deterministic finite-state machines (`payment-fsm.ts`, `booking-fsm.ts`) backed by Stripe Connect Express and authoritative Stripe webhooks.
- **SEO-First Server-Rendered Discovery:** Every public category, location, vendor profile, product listing, and editorial buying guide is server-rendered (SSR/ISR/SSG) with clean URLs, dynamic `sitemap.xml`, `robots.txt`, and truthful JSON-LD structured data.
- **Privacy-Preserving Gemini AI Layer:** Powered by Google's `@google/genai` (`gemini-3.8-flash` with `gemini-3.5-flash-lite` failover and `gemini-embedding-001` 1536d vectors) with `store: false` GDPR opt-out, automatic PII redaction (`sanitizeTextForLlm`), deterministic fallbacks, and strict human-in-the-loop controls.

---

## 2. Technical & Trust Architecture

| Layer | Technology & Implementation |
|---|---|
| **Web Application** | Next.js 16 App Router (`apps/web`, Vercel `lhr1`), React 19, Tailwind CSS v4 (`--sv-*` design tokens), Radix UI, Recharts |
| **Background & Realtime** | `apps/worker` (PDF/CSV export generation, Sharp image processing via Inngest), `apps/realtime` (WebSocket chat gateway + Upstash Redis pub/sub) |
| **Database & Search** | Neon Postgres with Drizzle ORM, PostGIS (`GEOGRAPHY`/WKT spatial queries), and `pgvector` (1536d cosine similarity) |
| **Auth & Security** | Clerk Auth with mandatory MFA for Vendor, Seller, and Admin routes; signed `httpOnly` impersonation cookies; Cloudflare Turnstile bot protection |
| **Payments & Payouts** | Stripe Connect Express, Stripe Elements (zero card data touches Servyn servers), integer-pence `Money` arithmetic, centralized `computeFee()` engine |
| **AI & Observability** | `@google/genai` Interactions API (`store: false`), Upstash Redis caching & rate limiting, Resend transactional email, PostHog (EU), Sentry, Leaflet maps |

---

## 3. Complete Feature Inventory (10 Pillars)

### Pillar 1: Public Discovery, SEO & Editorial Content
- **Landing & Hub Pages:** Home (`/`), All Services (`/services`), Categories (`/categories`), Locations (`/locations/[slug]`), Community (`/community`), Pricing (`/pricing`), Founding Vendor Offer (`/founding-vendor`), List With Us (`/list-with-us`), Waitlist / Early-Access (`/waitlist` / out-of-area notices).
- **Programmatic Local SEO Pages:** Server-rendered Category (`/services/[slug]`) and Category + Location (`/services/[slug]/[location]`) pages with unique editorial context, FAQs, breadcrumbs, and minimum-listing thin-page safeguards.
- **Vendor & Product Public Pages:**
  - Public Vendor Profiles (`/vendors/[slug]`): bio, service area (postcode district/area only — never home address), gallery lightbox, verification badge explainer, indicative pricing, live availability preview, customer reviews, policies, share popover, and `"Book"` / `"Message"` CTAs.
  - Product Detail (`/market/[slug]/[product]`) & Seller Storefronts (`/sellers/[slug]`): variants, retail & bulk tier pricing, stock status, postcode delivery estimate popover, back-in-stock alerts, and image zoom.
- **Editorial & Guides:** MDX-powered buying and booking guides (`/guides`, `/guides/[slug]`) with JSON-LD `Article` and `BreadcrumbList` markup.
- **Technical SEO:** Dynamic `sitemap.xml`, `robots.txt`, canonical tags, custom 404/410 (for removed vendors) and 500 states.

### Pillar 2: AI Match (C1) & Semantic Search
- **Classic Geo & Filter Search (`/search`):** Keyword, category, UK postcode/location autocomplete, price range, rating, verified-only filter, availability date picker, sort controls, and interactive Leaflet **List / Map** toggle.
- **Plain-English AI Match (`/ai-match`):**
  - Three-stage pipeline: (1) Gemini structured intent parsing (`ParsedQuerySchema`), (2) `pgvector` 1536d semantic + PostGIS geo retrieval, (3) Gemini re-ranking with grounded `"why this match"` explanations.
  - **Consent & Transparency (`/ai-match/how-it-works`):** Pre-submit disclosure of what is sent to the AI provider (zero PII), explicit user consent gate, `"Use classic search instead"` opt-out, and match-quality feedback capture.
  - Automatic graceful fallback to classic search if AI is unavailable or unconfigured.

### Pillar 3: Unified Identity, Multi-Role Switching & Onboarding
- **Single-Account Multi-Role Switching:** Header role switcher (`Customer` / `Vendor` / `Seller`) switches active context without re-authentication; MFA is enforced for provider and admin areas.
- **Customer Onboarding (`/onboarding/customer`):** Optional skippable setup for interests, default UK postcode/location, and notification preferences.
- **Vendor Onboarding Wizard (`/onboarding/vendor`):** Multi-step saved-progress wizard covering business profile, service area, initial service & pricing, availability, identity/insurance verification document upload (Cloudflare R2 presigned URLs), Stripe Connect Express onboarding (`/vendor/connect`), and policy acceptance.
- **Childcare Enhanced Tier (`/onboarding/childcare-verification`):** Specialized verification flow behind the `childcare.enhanced` feature flag collecting ID, DBS/equivalent status, references, qualifications, insurance, and safeguarding declaration — paired with clear public disclosures explaining what Servyn checks and does **not** certify.
- **Seller Onboarding Wizard (`/onboarding/seller`):** Dedicated flow for African-product sellers (storefront details, product categories, fulfilment/returns settings, payout setup) supporting open, invite-only, or approval-only curated modes.
- **Recruited Vendor Claim Flow (`/invite/[token]`):** HMAC-SHA256 signed invitation links generated by admins for Manchester vendor recruitment, carrying early-adopter fee-waiver eligibility.

### Pillar 4: Service Booking Engine & Vendor Operations
- **Slot & Availability Engine (`/vendor/availability`):** Weekly recurring hours, slot durations, lead times, buffer times, date-range blocks, and conflict warnings against existing bookings.
- **Three Booking Models (`/book/[serviceId]`):**
  - **Instant Book:** Immediate slot lock and Stripe payment.
  - **Request-to-Book:** Customer authorizes/submits request; vendor accepts or declines (`/vendor/requests`).
  - **Bespoke Quote (`/quotes`, `/quotes/[id]`, `/vendor/quotes`):** Customer submits project brief; vendor builds itemized quote; customer accepts and pays.
- **Childcare Booking Step:** Captures parent/guardian details, children's ages, emergency contact, and mandatory parental consent before payment.
- **Booking Lifecycle & 48h Auto-Release:**
  - Customer views (`/bookings`, `/bookings/[id]`) with status timeline, protected-payment badge, ICS/Google/Apple calendar export, linked chat, reschedule/cancel with live 48h/24h refund preview, `"Confirm service complete"` (`/bookings/[id]/completion`), and `"Report a problem"`.
  - Vendor views (`/vendor/bookings`, `/vendor/bookings/[id]`) with accept/decline, start service, mark complete, report no-show, and vendor-cancel (full refund to customer).
  - Durable Inngest `auto-release` timer releases held funds 48 hours after completion unless a dispute is opened.
- **Favourites & One-Click Rebook (`/saved`):** Save favourite vendors/listings and launch a prefilled rebook flow in one action.
- **Vendor Dashboard, Earnings & Accountant Exports (`/vendor`, `/vendor/earnings`, `/vendor/exports`):** Today's bookings, early-adopter fee-waiver status dialog, Stripe Express link, balance & payout timeline, statements, and background worker-generated CSV/PDF transaction exports (`"downloadable records you can share with your accountant"`).

### Pillar 5: African Products Marketplace & Seller Operations
- **Storefront & Catalog Management (`/seller`, `/seller/storefront`, `/seller/products`):** Custom storefront banner, returns/dispatch policies, product editor with variants, retail pricing, bulk quantity tiers, weight/dimensions, and stock management.
- **Cart, Checkout & Order Tracking (`/cart`, `/checkout`, `/orders`, `/orders/[id]`):** Multi-seller cart, saved UK address book (`/account/addresses`), Stripe checkout, confirmation page, status timeline (`pending` → `confirmed` → `processing` → `shipped` → `delivered` → `completed`), tracking carrier/number, and return requests.
- **Bulk Enquiries (`/seller/enquiries`, `/account/enquiries`):** Customers submit wholesale/bulk enquiries on product pages; sellers send custom quotes or decline; customers convert accepted quotes directly into orders.
- **7-Day Release-on-Fulfilment FSM (`/seller/orders`, `/seller/orders/[id]`):** Seller marks orders processing, shipped (with carrier/tracking), and delivered. Delivery transitions protected payment from `held` → `releasable` and schedules a durable 7-day Inngest `order-auto-release` job (halted automatically if a return is requested or dispute opened).

### Pillar 6: Protected Payments, Fee Engine, Waivers & Dispute Resolution
- **Centralized Fee Engine:** DB-backed `fee_config` singleton (5-minute Redis cache) supporting `taken_out` and `added_on_top` fee models, integrated with `fee_waivers` (platform-wide early-adopter cohorts or vendor-specific waivers).
- **Dispute & Evidence Workflow (`/disputes`, `/disputes/[id]`, `/vendor/disputes`):**
  - Either party can open a dispute with structured reason codes and upload evidence files to Cloudflare R2.
  - Vendors can respond with counter-evidence or accept a full refund.
  - Automatic SLA timer escalates unresolved disputes after 48 hours.
  - Outcome view (`/bookings/[id]/outcome`) displays exact refund/payout split and policy rule applied.

### Pillar 7: Reviews, Messaging, Moderation & Multi-Channel Notifications
- **Verified Reviews (`/bookings/[id]/review`, `/orders/[id]/review`, `/vendor/reviews`):** Post-completion/delivery review invitations via Inngest, star ratings + written feedback, moderation states (`pending` / `published` / `hidden`), vendor public replies, and review reporting.
- **Messaging & Real-Time Chat (`/messages`, Order Chat):** Booking- and order-linked conversations with WebSocket realtime support (`apps/realtime`) and polling fallback, conversation privacy/retention info popover, and message redaction controls.
- **Multi-Channel Notifications (`/notifications`, `/account/notifications`, `/unsubscribe`):** Resend transactional emails, in-app notification bell & centre, per-event notification preferences (email, SMS, push), and one-click HMAC-signed unsubscribe links.

### Pillar 8: Trust, Safeguarding, Privacy & UK GDPR Compliance
- **Safeguarding (`/safety`, `/childcare-safeguarding`, `/report/safeguarding`):** Dedicated safeguarding incident reporting from childcare bookings, chat, or the Safety Centre, routing directly to the priority Admin Safety queue.
- **Reporting & Bidirectional Blocking (`/report`, `/account/blocked`):** Users can report vendors, listings, reviews, or messages; blocked relationships are enforced bidirectionally across messaging, new bookings, and new product orders.
- **Automated Retention Rules:** Nightly Inngest `messaging.retention-purge` redacts expired message bodies in-place (`redacted = true`) while respecting `retention_held` flags on reported/disputed threads.
- **UK GDPR & Data Rights (`/account/privacy`, `/data-sharing`, `/privacy`):** Self-service GDPR data export requests (worker-generated downloadable archive), account deletion workflow with automatic blocker checks (open bookings, held payments, active disputes), separate marketing consent, and PECR cookie consent banner.
- **Versioned Policies & Re-Acceptance Gate:** Policy versions store effective dates and cancellation/refund rules; bookings pin their governing policy version at creation; major policy updates trigger an authenticated-shell re-acceptance dialog and user notifications.

### Pillar 9: Gemini AI Assistants (Admin + Vendor/Seller)
- **Admin AI Command Centre (`/admin` & Moderation/Support/Dispute Queues):**
  - **Runtime AI Health Briefing (`/admin`):** RBAC-scoped executive summary (`healthy` / `needs_attention` / `critical`) with prioritized *"What's wrong → Why it matters → Suggested action"* links, 10-minute Redis cache, 60s refresh cooldown, and deterministic rule-based fallback.
  - **Support Ticket Reply Drafter (`/admin/support/[id]`):** On-demand urgency/queue suggestion, UK-English draft reply, and internal checklist (human admin reviews and copies before sending).
  - **Dispute Case Summarizer (`/admin/disputes/[id]`):** Neutral case summary, customer vs. vendor positions, timeline highlights, missing evidence flags, and recommended resolution outcome.
  - **Moderation Triage (`/admin/reviews`, `/admin/listings`):** Inline risk level (`low` / `medium` / `high`), policy flags (off-platform contact, prohibited claims, spam), and copyable draft moderation reason.
- **Vendor & Seller AI Assistants:**
  - **V2 — Customer Chat Quick-Reply Suggestions:** On-demand `"Suggest replies"` / `"AI suggest"` in `OrderChatPanel` and `MessagesWorkspace` generating up to 3 tone-labeled drafts into the composer (never auto-sent).
  - **V3 — Review Reply Drafter:** Tone selector (`Warm` / `Professional` / `Empathetic`) and `"Draft with AI"` in `VendorReplyDialog` (`/vendor/reviews`).
  - **V4 — Profile & Pricing Coach (`VendorAiCoachCard`):** Mounted on `/vendor` and `/seller` dashboards; scores readiness (0–100) and gives up to 5 actionable links across profile media, Stripe Connect, verification, pricing, and listings (30-minute Redis cache + rule-based fallback).

### Pillar 10: Admin & Operations Console
- **Multi-Role RBAC & Gmail-Only Admin Invitations (`/admin/admin-users`, `/admin-invite/[token]`):**
  - Granular roles (`super_admin`, `support`, `trust_ops`, `social_growth`, `finance`) with server-authoritative permission enforcement across every `/admin/*` page and `/api/v1/admin/*` endpoint.
  - Super-admins invite new admins via `@gmail.com` / `@googlemail.com` addresses; acceptance requires verified Google OAuth + mandatory MFA.
- **Operational Telemetry (`/admin`):** 4 RBAC-scoped Recharts visualizations (30-day Bookings/Orders/GMV `ComposedChart`, Queue Backlog & SLA Breaches, Protected Payment Flow, Vendor & Seller Onboarding Funnel).
- **Full Operational Queues:**
  - Vendors (`/admin/vendors`, `/admin/vendors/[id]`), Verification & Document Viewer (`/admin/verification`), Listings Moderation (`/admin/listings`), Reviews (`/admin/reviews`), Bookings Oversight with force-cancel & status adjustment (`/admin/bookings`), Orders Oversight (`/admin/orders`), Disputes Console (`/admin/disputes`), Payments, Webhooks & Reconciliation (`/admin/payments`), Support & Audited Reported-Conversation Viewer (`/admin/support`), Safety & Safeguarding (`/admin/safety`), Reports (`/admin/reports`).
- **Governance, Growth & Analytics:**
  - Policy & Fee Configuration (`/admin/policy`), Vendor Recruitment Pipeline & Curated Seller Toggle (`/admin/recruitment`), SLA Settings (`/admin/sla`), Operating Playbooks (`/admin/ops`), Category & Location Taxonomy (`/admin/taxonomy`), Notification Templates & Delivery Logs (`/admin/notification-templates`), 7-Tab Success Analytics & Search Console with CSV Export (`/admin/analytics`), User Management with Read-Only Audited Impersonation (`/admin/users`), GDPR Data Rights Handler (`/admin/data-rights`), and Immutable Audit Log + CSV Export (`/admin/audit`).

---

## 4. Pre-Launch Gates & Guarded Feature Flags (`U05`)

Before live public transactions, the following external operational gates and feature flags are tracked in `U05`:
- **Guarded Feature Flags:** `payments.protected_release`, `childcare.enhanced`, and `accounting.mtd` remain explicitly flag-gated until legal/compliance sign-off.
- **External Launch Prerequisites:** Servyn Ltd company registration, ICO data-protection registration, contributor NDA/IP assignments, Stripe Connect platform approval, and Clerk DPA execution.
