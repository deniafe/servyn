# Servyn — Manual Testing Playbook (4 End-to-End User Stories)

This playbook provides **4 end-to-end manual test stories** involving a **Customer**, **Vendor**, **Seller**, and **Admin**. Together, these 4 stories exercise **100% of Servyn's implemented features** across Phases 1–4 (`U01`–`U37`).

---

## Test Setup & Accounts Needed

Prepare 4 test accounts (plus an optional Gmail address for admin invite testing):
1. **Customer Account (`customer@test.local`)** — Standard Clerk user; also used to test Customer-to-Seller dual-role switching in Story 2.
2. **Service Vendor Account (`vendor@test.local`)** — Recruited via `/invite/[token]` in Story 1; enroll MFA in Clerk security settings.
3. **Admin Account (`superadmin@gmail.com`)** — Configured in `SUPER_ADMIN_EMAILS` (or `pnpm admin:bootstrap`), signed in with Google OAuth + MFA.
4. **Specialist Admin Invite Target (`specialist@gmail.com`)** — Used in Story 4 to verify Gmail-only admin RBAC invitations.

**Environment Notes:**
- Use Stripe test cards (`4242...`) for checkout/booking payments and Stripe Connect Express test mode.
- Supply `GEMINI_API_KEY` in `.env.local` to test live Gemini responses (or omit it to verify the deterministic `rule_based_fallback` and graceful 503 messages).
- For non-production auto-release testing, set `SERVYN_AUTO_RELEASE_MS` / `SERVYN_ORDER_AUTO_RELEASE_MS` to a short interval (e.g. `15000`) if you want to watch the 48h/7d timers fire without waiting.

---

## User Story 1: End-to-End Service Discovery, Recruited Vendor + Childcare Verification, AI Coach, Protected Booking & Rebooking

**Cast:** **Amara** (Customer), **Nadia** (Manchester Childcare & Hair Vendor), **Tariq** (Super-Admin)  
**Covers:** Public SEO & Cookie Consent, Classic Geo/Map Search, AI Match (C1), Vendor Recruitment & Early-Adopter Fee Waiver, Vendor & Childcare Enhanced Onboarding, Availability & Calendar, Vendor AI Profile Coach (`V4`), Childcare Booking & Protected Payment, 48h Completion & Auto-Release, Reviews + Admin AI Review Triage + Vendor AI Review Reply (`V3`), Favourites, One-Click Rebook, Vendor Earnings & Accountant Exports.

### Steps

1. **Public Discovery, SEO & Cookie Consent (Amara — signed out)**
   - Visit `/`, `/services`, `/categories`, `/locations/manchester`, `/guides`, `/pricing`, `/founding-vendor`, `/company`, `/terms`, `/privacy`, `/cookies`.
   - **Verify:** Cookie consent banner appears on first visit; accept/customize preferences and confirm `/sitemap.xml` and `/robots.txt` return valid responses.
2. **Vendor Recruitment Link & Early-Adopter Waiver (Tariq → Nadia)**
   - **Tariq** signs in at `/admin-login`, opens `/admin/recruitment`, views the 50-vendor Manchester progress bar and category-mix tracker, and generates a vendor invitation link (`/invite/[token]`).
   - **Nadia** opens `/invite/[token]`, signs up, and enters `/onboarding/vendor`.
   - **Verify:** Mandatory 18+ age confirmation, saved-progress multi-step wizard (business profile, service area, initial service, availability, verification upload via R2, Stripe Connect `/vendor/connect`, policy acceptance).
3. **Childcare Enhanced Verification & Admin Approval (Nadia → Tariq)**
   - **Nadia** completes `/onboarding/childcare-verification` (ID, DBS/equivalent status, references, qualifications, insurance, safeguarding declaration).
   - **Tariq** opens `/admin/verification`, inspects Nadia's uploaded documents in the Document Viewer sheet, and approves her verification.
   - **Verify:** Nadia's public profile `/vendors/[slug]` shows her verification badge and the `"What Servyn checks and doesn't"` popover (confirming it clearly states what Servyn checks vs. does not certify).
4. **Vendor Dashboard, Early-Adopter Dialog & AI Profile Coach `V4` (Nadia)**
   - **Nadia** visits `/vendor`, clicks the Early-Adopter badge to inspect her fee-waiver period, and checks `VendorAiCoachCard`.
   - **Verify:** Readiness score (0–100), prioritized recommendations, and `"Refresh tips"` (clicking twice within 60s returns the cooldown rate-limit message).
   - **Nadia** opens `/vendor/availability` to set weekly hours and block a future date, then `/vendor/services` to publish a childcare/hair service.
5. **AI Match (C1) & Geo/Map Search (Amara)**
   - **Amara** signs up at `/sign-up`, completes or skips `/onboarding/customer`, and visits `/ai-match` and `/ai-match/how-it-works`.
   - She reviews the pre-submit AI disclosure, grants consent, and searches in plain English (e.g., *"braids or childcare in Manchester this weekend under £80"*).
   - She also tests `"Use classic search instead"` on `/search`, toggling **List / Map** (Leaflet), filters, and location autocomplete.
6. **Childcare Booking & Protected Payment (Amara → Nadia)**
   - **Amara** clicks `"Book"` on Nadia's service (`/book/[serviceId]`), selects a slot, completes the **Childcare Details** step (parent/guardian, children's ages, emergency contact, parental consent), acknowledges the cancellation policy summary, and pays with a Stripe test card.
   - **Verify:** Booking confirmation page loads; payment state shows `"Protected payment"` terminology.
   - **Nadia** sees the booking on `/vendor/bookings` and `/vendor/bookings/[id]`, accepts (if request-based), starts service, and marks it complete.
7. **Completion Confirmation & 48h Auto-Release (Amara → Nadia)**
   - **Amara** opens `/bookings/[id]` and `/bookings/[id]/completion`, checks the 48-hour auto-release countdown and `"What happens after 48 hours?"` explainer, and clicks `"Confirm service complete"`.
   - **Verify:** Protected payment transitions from `held` → `releasable` → `released` (or via 48h Inngest timer) and appears in `/vendor/earnings`.
8. **Review, Admin AI Triage & Vendor AI Reply `V3` (Amara → Tariq → Nadia)**
   - **Amara** submits a review at `/bookings/[id]/review`.
   - **Tariq** opens `/admin/reviews`, clicks `"AI Triage"` on the review (verifies risk pill, flags, and `"Copy reason"` button), and clicks `"Publish"`.
   - **Nadia** opens `/vendor/reviews`, clicks `"Reply"`, selects a tone (`Warm` / `Professional` / `Empathetic`), clicks `"Draft with AI"` (`V3`), edits the draft, and posts her public reply.
9. **Favourites, Rebook & Accountant Exports (Amara & Nadia)**
   - **Amara** favourites Nadia's profile, opens `/saved`, and clicks **Rebook** to launch a prefilled booking.
   - **Nadia** opens `/vendor/exports`, generates a CSV/PDF transaction export, and downloads it (`"downloadable records you can share with your accountant"`).

---

## User Story 2: African Products Marketplace, Dual-Role Customer-to-Seller Journey, Bulk Enquiries & Order Fulfilment FSM

**Cast:** **Amara** (Customer switching to Seller role), **Kwame** (Customer), **Tariq** (Super-Admin)  
**Covers:** Curated Seller Onboarding Mode, Dual-Role Header Switcher (`Customer` ↔ `Seller`), Seller Storefront & Product Editor (Retail + Bulk Tiers), Seller AI Profile Coach (`V4`), Market Discovery & Postcode Delivery Estimate, Stock Alerts, Multi-Seller Cart & Checkout, Order Tracking & Order Chat with Seller AI Quick-Replies (`V2`), 7-Day Release-on-Fulfilment FSM, Bulk Enquiry → Quote → Order Conversion, Return Request & Refund, Product Reviews, Admin Orders/Payments/Reconciliation Console.

### Steps

1. **Curated Seller Mode & Dual-Role Switch (Tariq → Amara)**
   - **Tariq** checks `/admin/recruitment` and sets Seller Onboarding Mode to `open` (or `invite_only` to verify non-invited users receive a `403` restriction).
   - **Amara** (logged in with her existing Customer account) clicks **Become a Seller** / `/onboarding/seller` — **no second login created** — and switches between `Customer` and `Seller` via the global header role switcher.
2. **Storefront, Product Creation & Seller AI Coach `V4` (Amara as Seller)**
   - **Amara** visits `/seller`, inspects `VendorAiCoachCard` (`role="seller"`), and follows its links to `/seller/storefront` (sets banner, returns policy, dispatch days).
   - She creates two products at `/seller/products/new`: one with retail + bulk quantity tiers (e.g. 5+ units discounted) and one with `stock = 0` to test stock alerts.
3. **Market Discovery, Delivery Estimate & Stock Alerts (Kwame)**
   - **Kwame** browses `/market`, `/market/[slug]`, and `/market/[slug]/[product]`, tests image zoom, enters a UK postcode in the **Delivery Estimate** popover, and subscribes to a back-in-stock alert on the out-of-stock item.
   - **Amara** restocks the item on `/seller/products/[id]` and verifies the back-in-stock flow.
4. **Cart, Address Book & Stripe Checkout (Kwame)**
   - **Kwame** adds retail items to `/cart` (and tests the mini-cart sheet), saves a delivery address in `/account/addresses`, and completes `/checkout` with a Stripe test card.
   - **Verify:** Order confirmation loads; `/orders` and `/orders/[id]` show `confirmed` status and `held` protected payment.
5. **Order Chat & Seller AI Quick-Replies `V2` (Kwame ↔ Amara)**
   - **Kwame** sends a message in the **Order Chat** panel on `/orders/[id]`.
   - **Amara** opens `/seller/orders/[id]`, clicks `"Suggest replies"` in `OrderChatPanel` (`enableAiReplies`), clicks a suggested draft to populate the composer, edits it, and sends.
   - **Verify:** AI never auto-sends; clicking a chip only fills the input.
6. **Fulfilment & 7-Day Release-on-Fulfilment FSM (Amara → Kwame)**
   - **Amara** marks the order `processing` → `shipped` (entering carrier & tracking number) → `delivered` on `/seller/orders/[id]`.
   - **Verify:** `delivered` transitions protected payment from `held` → `releasable` and schedules `order-auto-release`.
7. **Bulk Enquiry → Quote → Order Conversion (Kwame ↔ Amara)**
   - **Kwame** opens the **Bulk Enquiry** dialog on a product page and submits a wholesale request.
   - **Amara** sees it on `/seller/enquiries` and sends a custom quote.
   - **Kwame** views `/account/enquiries` and converts the accepted quote into a paid order.
8. **Return Request & Refund + Product Review (Kwame ↔ Amara)**
   - On an order, **Kwame** submits a **Request Return** dialog; **Amara** accepts the return on `/seller/orders/[id]`.
   - **Verify:** `order-auto-release` is cancelled and payment transitions `releasable/held → refund_pending → refunded`.
   - On the delivered order, **Kwame** leaves a product review at `/orders/[id]/review` and views `/account/payments` for receipts.
9. **Admin Orders, Payments & Reconciliation (Tariq)**
   - **Tariq** inspects `/admin/orders` and `/admin/payments` (Payments, Webhooks, and Reconciliation banner + `"Refresh"` button).

---

## User Story 3: Bespoke Quote Flow, Messaging, Cancellation, Dispute Resolution, Safeguarding, Reporting & Blocking

**Cast:** **Kwame** (Customer), **Nadia** (Service Vendor), **Tariq** (Super-Admin)  
**Covers:** Bespoke Quote Request & Builder, `/messages` Workspace + Vendor AI Chat Suggestions (`V2`), Cancellation Refund Preview & Pinned Policy Enforcement, Dispute Opening & R2 Evidence Upload, Vendor Dispute Response, Admin AI Dispute Summarizer & Resolution, Outcome Breakdown, Safeguarding Incident Reporting & Admin Safety Queue, Abuse Reporting, Bidirectional Blocking, Admin AI Support Reply Drafter & Audited Reported-Conversation Viewer, Flagged Listing AI Triage.

### Steps

1. **Bespoke Quote Request & Quote Builder (Kwame ↔ Nadia)**
   - **Kwame** submits a bespoke event/service quote request; **Nadia** builds and sends a quote from `/vendor/quotes`; **Kwame** reviews `/quotes/[id]`, accepts, and pays.
2. **Messages Workspace & Vendor AI Chat Suggestions `V2` (Kwame ↔ Nadia)**
   - **Kwame** and **Nadia** exchange messages on `/messages`.
   - In provider perspective, **Nadia** clicks `"AI suggest"`, confirms up to 3 tone-labeled drafts appear, switches to a different thread (verifying stale suggestions clear automatically), and sends an edited reply.
   - Both parties inspect the **Conversation Info** popover (privacy note, 90-day retention notice, report/block links).
3. **Cancellation Refund Preview (Kwame)**
   - On a separate upcoming booking (`/bookings/[id]`), **Kwame** opens **Cancel Booking** to verify the live refund calculation (48h / 24–48h / <24h rules) pinned to the booking's policy version.
4. **Dispute Opening, Evidence Upload & Admin AI Dispute Summarizer (Kwame → Nadia → Tariq)**
   - On the completed quote booking, **Kwame** clicks `"Report a problem"` to open a dispute (`/disputes/[id]`) and uploads an evidence file (R2 presigned URL).
   - **Nadia** views `/vendor/disputes` and submits counter-evidence.
   - **Tariq** opens `/admin/disputes/[id]`, clicks `"Summarize case with AI"`, reviews the neutral summary, customer/vendor positions, missing evidence flags, recommended outcome, and `"Copy draft note"`, then resolves the dispute (e.g. partial refund).
   - **Verify:** Both parties see the exact split on `/bookings/[id]/outcome`.
5. **Safeguarding Incident Report & Safety Queue (Kwame → Tariq)**
   - **Kwame** visits `/safety` and `/report/safeguarding` (or the safeguarding link from a childcare booking/chat) and submits an urgent safeguarding report.
   - **Tariq** opens `/admin/safety` and verifies the report appears in the priority Safeguarding queue.
6. **Abuse Reporting, Bidirectional Blocking & Admin AI Support Co-Pilot (Kwame ↔ Nadia → Tariq)**
   - **Kwame** reports a message/user via `/report`, creating a `listing_reports` ticket, and blocks **Nadia** (`POST /api/v1/users/[id]/block`).
   - **Verify:** Bidirectional block prevents new messages, bookings, and product orders between **Kwame** and **Nadia**; **Kwame** can view/unblock her on `/account/blocked`.
   - **Tariq** opens `/admin/support/[id]`, clicks `"Draft reply with AI"` (verifying urgency, suggested queue, UK-English draft, and `"Copy into note box"` without auto-sending), and opens the **Reported Conversation** sheet (verifying an `audit_log` access entry is recorded).
7. **Flagged Listing AI Triage (Tariq)**
   - **Tariq** opens `/admin/listings`, clicks `"AI Triage"` on a flagged listing, and verifies the inline risk pill, policy flags, explanation, and copyable `draftReason`.

---

## User Story 4: Admin Command Centre, Multi-Role RBAC, Policy Versioning, Analytics, Notifications, Impersonation & UK GDPR

**Cast:** **Tariq** (`super_admin`), **Sadia** (`support`-only Admin), **Kwame** (Customer)  
**Covers:** Admin MFA & Multi-Role RBAC, Gmail-Only Admin Invitations, Admin AI Health Briefing & 4 RBAC-Scoped Recharts Charts, Policy Versioning & Mandatory Re-Acceptance Gate, Fee Config & Waivers, SLA/Playbooks/Taxonomy, 7-Tab Analytics & CSV Export, Notification Preferences/Templates/Unsubscribe, User Management, Read-Only Audited Impersonation & Suspension, UK GDPR Data Export & Account Erasure Blockers, Audit Log & CSV Export.

### Steps

1. **Multi-Role RBAC & Gmail-Only Admin Invitations (Tariq → Sadia)**
   - **Tariq** opens `/admin/admin-users`, attempts to invite a non-Gmail email (verifies rejection), then invites `specialist@gmail.com` with role `support`.
   - **Sadia** opens `/admin-invite/[token]`, signs in with Google OAuth + MFA, and accepts the admin invitation.
2. **RBAC-Scoped Admin AI Health Briefing & 4 Telemetry Charts (Tariq vs. Sadia)**
   - **Tariq** (`super_admin`) opens `/admin`: verifies the **Runtime AI Briefing** card (status pill, prioritized action links, `"Refresh briefing"` with 60s cooldown) and all **4 Recharts charts** (*Bookings, orders & GMV* `ComposedChart`, *Queue backlog & SLA breaches*, *Protected payment flow*, *Vendor & seller onboarding funnel*).
   - **Sadia** (`support`-only) opens `/admin`: verifies her AI briefing and Queue Backlog chart **only** include Support data (no Safety/Disputes/Payments/GMV data), and that visiting `/admin/payments` or `/admin/admin-users` is blocked with `403`.
3. **Policy Versioning & Mandatory Re-Acceptance Gate (Tariq → Kwame)**
   - **Tariq** opens `/admin/policy`, creates a new policy version with `requireReacceptance: true`, and also updates `fee_config` / `fee_waivers`.
   - **Kwame** refreshes `/dashboard`: verifies the non-dismissible **Policy Acceptance Dialog** appears, clicks **Accept**, and confirms navigation unlocks (and existing bookings retain their original pinned policy version).
4. **SLA Settings, Operating Playbooks & Taxonomy (Tariq)**
   - **Tariq** visits `/admin/sla` (updates SLA thresholds), `/admin/ops` (reads operational playbooks), and `/admin/taxonomy` (inspects categories and locations).
5. **7-Tab Analytics & Search Console Export (Tariq)**
   - **Tariq** opens `/admin/analytics`, switches across all 7 tabs (*Supply*, *Discovery*, *Booking Health*, *Trust*, *Repeat Usage*, *Commerce*, *Search Console*), opens the Metric Definitions sheet, and downloads a CSV export.
6. **Notifications, Templates & One-Click Unsubscribe (Kwame & Tariq)**
   - **Kwame** opens `/notifications` (and header bell popover), updates per-event channels on `/account/notifications`, and tests `/unsubscribe`.
   - **Tariq** opens `/admin/notification-templates`, inspects delivery rates/send logs, and previews a sandboxed HTML email template.
7. **User Management, Audited Read-Only Impersonation & Suspension (Tariq → Kwame)**
   - **Tariq** opens `/admin/users/[id]` for **Kwame**, starts **Impersonation**, and verifies the `ImpersonationBanner` appears, customer pages load in read-only mode, AI assistant endpoints return `403`, and `/admin` routes redirect safely. He clicks **Stop Impersonating**.
   - **Tariq** tests suspending and reinstating a test user (and verifies `/suspended` appeal notice).
8. **UK GDPR Data Export, Account Deletion Blockers & Audit Log (Kwame → Tariq)**
   - **Kwame** visits `/account/privacy` and `/data-sharing`, toggles marketing consent, requests a **GDPR Data Export**, and tests **Delete Account** while having an active/open booking or held payment (verifies the **Account Deletion Blockers** page prevents unsafe deletion).
   - **Tariq** processes the export in `/admin/data-rights` (generating a signed URL) and inspects `/admin/audit` (filtering by actor/date and exporting CSV).

---

## Complete Feature Coverage Matrix

| Feature Pillar (`feature_list.md`) | Covered In |
|---|---|
| **1. Public Discovery, SEO & Editorial Content** | Story 1 (Steps 1, 3), Story 2 (Step 3) |
| **2. AI Match (C1) & Semantic Search** | Story 1 (Step 5) |
| **3. Unified Identity, Multi-Role Switching & Onboarding** | Story 1 (Steps 2, 3, 5), Story 2 (Step 1) |
| **4. Service Booking Engine & Vendor Operations** | Story 1 (Steps 4, 6, 7, 9), Story 3 (Steps 1, 3) |
| **5. African Products Marketplace & Seller Operations** | Story 2 (Steps 2–8) |
| **6. Protected Payments, Fee Engine, Waivers & Disputes** | Story 1 (Steps 2, 6, 7), Story 2 (Steps 6, 8, 9), Story 3 (Steps 3, 4), Story 4 (Step 3) |
| **7. Reviews, Messaging, Moderation & Notifications** | Story 1 (Step 8), Story 2 (Steps 5, 8), Story 3 (Steps 2, 6, 7), Story 4 (Step 6) |
| **8. Trust, Safeguarding, Privacy & UK GDPR** | Story 1 (Steps 1, 3), Story 3 (Steps 5, 6), Story 4 (Steps 3, 8) |
| **9. Gemini AI Assistants (Admin + Vendor/Seller V2, V3, V4)** | Story 1 (Steps 4, 8), Story 2 (Steps 2, 5), Story 3 (Steps 2, 4, 6, 7), Story 4 (Step 2) |
| **10. Admin & Operations Console (RBAC, Telemetry, Ops)** | Story 1 (Steps 2, 3, 8), Story 2 (Steps 1, 9), Story 3 (Steps 4–7), Story 4 (Steps 1–8) |
