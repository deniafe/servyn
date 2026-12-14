# Servyn — Manual Testing Playbook (Guided Everyday Walkthrough)

Welcome to **Servyn**, a UK-focused marketplace where people in Manchester and across the UK book trusted Afro-Caribbean services (such as hair braiding, barbering, catering, tailoring, and childcare) and shop for authentic African food staples, beauty products, and handmade crafts.

This playbook is written in plain, everyday language so anyone—even someone opening Servyn for the very first time—can follow along from start to finish like a real-life story. By walking through these **4 stories**, you will test every single feature of the platform.

---

## Welcome & Quick Orientation

Before you begin, here is how Servyn is laid out so you always know where to click:

- **The Top Navigation Bar (on every page):**
  - On the left, the **Servyn** logo takes you back to the home page.
  - In the centre, you will find **Browse**, **Services**, and **Market** to explore service providers and African product shops.
  - On the right, you will see your **Shopping Basket** icon, **Notifications Bell**, **Messages** icon (a speech bubble), the **List a service** button, your **Workspace Switcher** (which lets you switch between *Customer*, *Vendor*, *Seller*, and *Admin* views using a single account), and your **Profile Picture**.
- **Signing In with Email & Password:**
  - Every test account below can sign in directly at `/sign-in` (or `/admin-login` for administrators) using **Email address + Password**—no Google account required.
  - If Servyn asks for a 6-digit email verification code on a new browser, enter **`424242`**.
  - Anyone new can also create a brand-new account at `/sign-up` using just an **email address and password** (or Google).
- **Test Payments (No Real Money):**
  - Whenever a step asks you to pay for a booking or product order, use the Stripe test card **`4242 4242 4242 4242`**, any future expiry date (such as `12/28`), and any 3-digit security code (such as `424`).
- **How the 60-Second Demo Auto-Release Timer Works:**
  - On the live site, money is held safely ("protected payment") for **48 hours** after a service finishes (or **7 days** after a product order is delivered) so the customer has time to confirm everything went well.
  - In our testing environment, this timer is shortened to **60 seconds** (`SERVYN_AUTO_RELEASE_MS=60000` and `SERVYN_ORDER_AUTO_RELEASE_MS=60000`) so you can actually watch the countdown tick down in real time and see the payment release automatically without waiting days.

---

## Ready-to-Use Test Accounts

All 6 accounts below are pre-created and ready to use with **Email + Password**:

| Character & Role | Email Address | Password | What They Do in This Playbook |
|---|---|---|---|
| **Amara** — Customer 1 | `qa.customer+clerk_test@example.com` | `ServynQA#2026!` | Discovers services, books Nadia, confirms completion, and later activates her **Seller** mode without creating a second login. |
| **Kwame** — Customer 2 | `qa.customer2+clerk_test@example.com` | `ServynQA#2026!` | Shops Tunde's African Market storefront, orders wholesale/bulk items, chats with providers, and tests cancellations, disputes, and privacy tools. |
| **Nadia** — Service Vendor | `qa.vendor+clerk_test@example.com` | `ServynQA#2026!` | Offers Afro-Caribbean hair & childcare services in Manchester, sets her calendar, replies to reviews, and tracks her earnings. |
| **Tunde** — Product Seller | `qa.seller+clerk_test@example.com` | `ServynQA#2026!` | Runs *Tunde's Lagos Pantry & Craft* storefront, lists retail and bulk-tier products, ships orders, and answers wholesale enquiries. |
| **Tariq** — Super Admin | `qa.superadmin+clerk_test@gmail.com` | `ServynQA#2026!` | Has full access to the Servyn Admin Command Centre: approves verifications, resolves disputes, invites staff, and checks platform health. |
| **Sadia** — Support Admin | `qa.supportadmin+clerk_test@gmail.com` | `ServynQA#2026!` | A specialist support team member who can handle customer support queues but is blocked from sensitive finance/admin areas. |

> **Tip:** To avoid logging out and back in constantly, open a normal browser window for your Customer, an Incognito/Private window for your Vendor/Seller, and a second browser profile for Tariq (Admin).

---

## Story 1: Amara Finds & Books Childcare, Nadia Gets Verified & Paid

**The Story:** Amara is a mum in Manchester looking for trusted weekend childcare and hair braiding. Nadia is a local specialist joining Servyn for the first time. Tariq oversees approvals from the admin desk.

1. **Exploring Servyn as a First-Time Visitor (Amara — signed out)**
   - Open the home page (`/`), then click through **Services** (`/services`), **Categories** (`/categories`), **Manchester** (`/locations/manchester`), **Guides** (`/guides`), **Pricing** (`/pricing`), **Founding Vendor** (`/founding-vendor`), and the legal pages (`/company`, `/terms`, `/privacy`, `/cookies`).
   - **What you should see:** A cookie preference bar appears on your first visit—accept or customise it and confirm it stays dismissed. The pages load cleanly with local Manchester listings and clear pricing information.

2. **Inviting Nadia & Walking Through Vendor Setup (Tariq → Nadia)**
   - **Tariq** signs in at `/admin-login` using his email (`qa.superadmin+clerk_test@gmail.com`) and password, opens **Recruitment** (`/admin/recruitment`), views the Manchester 50-vendor launch progress bar, and creates a vendor invitation link.
   - **Nadia** opens that invitation link in a fresh browser window and signs up (or signs in) to enter the **Vendor Setup Wizard** (`/onboarding/vendor`).
   - **What you should see:** A friendly step-by-step form asking Nadia to confirm she is 18 or older, fill in her business name and Manchester service area, add her first service, set her working hours, upload her ID document, connect her payout account (`/vendor/connect`), and accept Servyn's terms. Her progress saves automatically between steps.

3. **Childcare Safety Checks & Admin Approval (Nadia → Tariq)**
   - Because Nadia offers childcare, she visits `/onboarding/childcare-verification` and fills in her identity details, DBS/background check status, two references, qualifications, insurance, and safeguarding declaration.
   - **Tariq** opens **Verifications** (`/admin/verification`), clicks on Nadia's application to view her uploaded documents in the side viewer, and clicks **Approve**.
   - **What you should see:** Visit Nadia's public profile (`/vendors/nadia-hair-childcare-qa`). Her verified badge is visible, and clicking **"What Servyn checks and doesn't"** clearly explains in plain English what documents Servyn checked and what Servyn does not certify.

4. **Nadia's Dashboard, Founding Fee Waiver & Profile Coach (Nadia)**
   - **Nadia** opens her **Vendor Dashboard** (`/vendor`) and clicks her **Early-Adopter** badge to see how long her fee-free launch period lasts.
   - She looks at the **AI Profile Coach** card on her dashboard, reads her readiness score (0–100) and personalised tips, and clicks **Refresh tips**. (Clicking it twice within 60 seconds shows a polite cooldown notice.)
   - She visits **Availability** (`/vendor/availability`) to set her weekly opening hours and block off a future day off, then publishes a service in **My Services** (`/vendor/services`).

5. **Searching with AI Match vs. Classic Map Search (Amara)**
   - **Amara** signs in at `/sign-in` with `qa.customer+clerk_test@example.com` and visits **AI Match** (`/ai-match`) and `/ai-match/how-it-works`.
   - She reads the short privacy notice, agrees to try AI Match, and types a natural request such as *"braids or childcare in Manchester this weekend under £80"*.
   - **What you should see:** Servyn suggests matching providers with clear reasons why they fit. Amara also clicks **"Use classic search instead"** (`/search`) to test switching between **List** and **Map** view, filtering by category, and typing a Manchester postcode or area.

6. **Booking Childcare & Paying Safely (Amara → Nadia)**
   - **Amara** clicks **Book** on Nadia's service (`/book/[serviceId]`), picks a time slot, fills in the **Childcare Details** step (parent/guardian name, children's ages, emergency contact, and parental consent), reads the cancellation summary, and pays with the Stripe test card (`4242 4242 4242 4242`).
   - **What you should see:** The booking confirmation page opens and clearly describes the payment as a **Protected payment** (held safely until the appointment is finished).
   - **Nadia** opens **Vendor Bookings** (`/vendor/bookings`), opens the booking, accepts it (if required), marks it as started, and then clicks **Mark complete**.

7. **Watching the 60-Second Auto-Release Timer & Confirming Completion (Amara → Nadia)**
   - **Amara** opens the booking (`/bookings/[id]`) and its completion page (`/bookings/[id]/completion`).
   - **What you should see:** A warm banner explains that Nadia marked the service complete and shows a **live ticking countdown** (about 60 seconds in testing mode, representing the 48-hour window on the live site), along with a **"What happens after 48 hours?"** explainer.
   - You can either **wait ~60 seconds** to watch the timer count down to zero and release the money automatically, **or** click **Confirm service complete** right away to release it immediately.
   - **What you should see:** The payment moves from *Held* to *Released*, and Nadia sees the payout appear in **Earnings** (`/vendor/earnings`).

8. **Leaving a Review, Admin Moderation & AI Reply Helper (Amara → Tariq → Nadia)**
   - **Amara** leaves a star rating and written review at `/bookings/[id]/review`.
   - **Tariq** opens **Reviews** (`/admin/reviews`), clicks **AI Triage** to check for any red flags, copies a reason if needed, and clicks **Publish**.
   - **Nadia** opens **Vendor Reviews** (`/vendor/reviews`), clicks **Reply**, picks a tone (*Warm*, *Professional*, or *Empathetic*), clicks **Draft with AI**, tweaks a few words, and posts her public reply.

9. **Saving Favourites, Rebooking & Downloading Accountant Records (Amara & Nadia)**
   - **Amara** taps the heart icon to save Nadia, opens **Saved** (`/saved`), and clicks **Rebook** to start a new booking with her details prefilled.
   - **Nadia** opens **Exports** (`/vendor/exports`), generates a CSV or PDF summary, and downloads it—showing the exact wording *"downloadable records you can share with your accountant"*.

---

## Story 2: Shopping Tunde's African Market Store, Switching to Seller Mode & Order Delivery

**The Story:** Tunde runs *Tunde's Lagos Pantry & Craft*, selling authentic African groceries and fabrics. Kwame shops Tunde's store for both everyday groceries and a wholesale event order. Meanwhile, Amara decides she wants to sell products too—using her existing Customer account without creating a second login.

1. **Tunde's Storefront & Adding Retail + Bulk Products (Tunde)**
   - **Tunde** signs in at `/sign-in` using `qa.seller+clerk_test@example.com` and opens **Seller Dashboard** (`/seller`).
   - He checks his **Seller Profile Coach** tips, visits **Storefront** (`/seller/storefront`) to review his shop tagline, dispatch days, and returns policy, and opens **Add Product** (`/seller/products/new`).
   - He creates two products:
     1. A **retail + bulk** item (e.g., *Ijebu Garri 2kg* at £6.50, with a bulk discount when buying 5 or more units).
     2. An **out-of-stock** item (`stock = 0`, e.g., *Smoked Catfish Pack*) so Kwame can test back-in-stock alerts.

2. **Amara Switches from Customer to Seller with One Account (Tariq → Amara)**
   - **Tariq** checks **Recruitment** (`/admin/recruitment`) and confirms **Seller Onboarding Mode** is set to *Open* (he can also toggle it to *Invite only* briefly to confirm uninvited users are politely blocked).
   - **Amara** (still signed in with her Customer account `qa.customer+clerk_test@example.com`) visits `/onboarding/seller` and completes seller setup.
   - **What you should see:** Amara never creates a second password or email. She simply clicks the **Workspace Switcher** in the top navbar to flip seamlessly between **Customer** and **Seller**.

3. **Browsing the Market, Checking Delivery Estimates & Stock Alerts (Kwame → Tunde)**
   - **Kwame** signs in with `qa.customer2+clerk_test@example.com` and browses **Market** (`/market`), opens a category (`/market/[slug]`), and clicks on Tunde's products (`/market/[slug]/[product]`).
   - He zooms in on the product photo, enters a UK postcode in **Delivery Estimate** to see estimated arrival days, and clicks **Notify me when back in stock** on Tunde's out-of-stock item.
   - **Tunde** opens that product in `/seller/products/[id]` and updates the stock from `0` to `10`.
   - **What you should see:** Kwame receives a back-in-stock notification.

4. **Basket, Saved Addresses & Checkout (Kwame)**
   - **Kwame** adds Tunde's in-stock items to his **Basket** (testing both the slide-out mini-basket and `/cart`), saves a UK delivery address in **Addresses** (`/account/addresses`), and checks out at `/checkout` with the Stripe test card.
   - **What you should see:** The order confirmation page loads, and **My Orders** (`/orders`) shows the order as *Confirmed* with its payment safely *Held*.

5. **Order Chat & Seller Quick-Reply Suggestions (Kwame ↔ Tunde)**
   - **Kwame** opens his order (`/orders/[id]`) and sends Tunde a quick message asking about delivery timing.
   - **Tunde** opens the order in **Seller Orders** (`/seller/orders/[id]`), clicks **Suggest replies**, selects one of the suggested drafts (notice it only fills the text box and never sends automatically), edits it, and clicks **Send**.

6. **Shipping, Delivery & the 60-Second Demo Payout Timer (Tunde → Kwame)**
   - On `/seller/orders/[id]`, **Tunde** moves the order through **Processing** → **Shipped** (entering a courier name and tracking number) → **Delivered**.
   - **What you should see:** Marking the order *Delivered* moves the protected payment to *Releasable* and starts the **60-second demo auto-release timer** (representing the 7-day post-delivery window on the live site). Waiting ~60 seconds lets you see the payout complete automatically.

7. **Wholesale Bulk Enquiry → Custom Quote → Paid Order (Kwame ↔ Tunde)**
   - **Kwame** opens a product page, clicks **Request Bulk Quote**, and asks Tunde for 20 units for a family celebration.
   - **Tunde** opens **Enquiries** (`/seller/enquiries`), sets a custom wholesale price, and sends the quote.
   - **Kwame** opens **My Enquiries** (`/account/enquiries`), reviews Tunde's quote, and accepts & pays for it.

8. **Returns, Refunds & Product Reviews (Kwame ↔ Tunde)**
   - On an order, **Kwame** clicks **Request Return** and submits a reason; **Tunde** opens `/seller/orders/[id]` and clicks **Accept Return**.
   - **What you should see:** Any pending auto-release timer is cancelled immediately, and the payment moves cleanly to *Refunded*.
   - On Kwame's delivered order, he leaves a product review at `/orders/[id]/review` and checks his receipts in **Payments** (`/account/payments`).

9. **Admin Oversight of Orders & Payments (Tariq)**
   - **Tariq** opens **Admin Orders** (`/admin/orders`) and **Admin Payments** (`/admin/payments`) to confirm every order, payment state, and reconciliation check matches.

---

## Story 3: Custom Event Quotes, Chat, Cancellations, Disputes & Keeping People Safe

**The Story:** Kwame needs custom catering for a birthday party and messages Nadia directly. When plans change on one booking and a disagreement happens on another, Servyn handles refunds, evidence uploads, and safety reports fairly.

1. **Requesting & Paying for a Custom Quote (Kwame ↔ Nadia)**
   - **Kwame** sends Nadia a custom event quote request; **Nadia** opens **Quotes** (`/vendor/quotes`), builds an itemised quote, and sends it.
   - **Kwame** opens `/quotes/[id]`, reviews the breakdown, accepts, and pays with the test card.

2. **Using the Messages Workspace & AI Reply Drafts (Kwame ↔ Nadia)**
   - **Kwame** clicks the **Messages** icon (the speech bubble in the top navbar) to open `/messages` and chats with Nadia.
   - **Nadia** clicks **AI suggest** to see up to 3 tone-labelled reply ideas, switches to another conversation thread (confirming old suggestions disappear so she never sends a reply to the wrong person), and sends an edited reply.
   - Both click the **Conversation Info** button to see the privacy note, 90-day message retention notice, and report/block shortcuts.

3. **Checking Cancellation Refunds Before Cancelling (Kwame)**
   - On an upcoming booking (`/bookings/[id]`), **Kwame** clicks **Cancel Booking** to preview the exact refund calculation (based on whether it is more than 48 hours, 24–48 hours, or under 24 hours before the appointment) before deciding.

4. **Opening a Dispute, Uploading Proof & Fair Admin Resolution (Kwame → Nadia → Tariq)**
   - On a completed booking, **Kwame** clicks **Report a problem** (`/disputes/[id]`), explains what went wrong, and uploads a photo as evidence.
   - **Nadia** views **Vendor Disputes** (`/vendor/disputes`) and uploads her side of the story.
   - **Tariq** opens **Admin Disputes** (`/admin/disputes/[id]`), clicks **Summarize case with AI** to read a neutral summary of both sides and spot any missing evidence, and resolves the dispute (for example, a partial refund).
   - **What you should see:** Both Kwame and Nadia see the exact penny-for-penny outcome breakdown on `/bookings/[id]/outcome`.

5. **Reporting an Urgent Safeguarding Concern (Kwame → Tariq)**
   - **Kwame** visits **Safety** (`/safety`) and **Report Safeguarding** (`/report/safeguarding`) to submit an urgent childcare safety concern.
   - **Tariq** opens **Admin Safety** (`/admin/safety`) and sees the report at the top of the priority queue.

6. **Reporting Abuse, Blocking Users & Support Review (Kwame ↔ Nadia → Tariq)**
   - **Kwame** reports a message via `/report` and blocks **Nadia**.
   - **What you should see:** Neither Kwame nor Nadia can message, book, or order from each other while blocked. Kwame can view or unblock her anytime at **Blocked Users** (`/account/blocked`).
   - **Tariq** opens the ticket in **Admin Support** (`/admin/support/[id]`), clicks **Draft reply with AI** (which fills a polite UK-English note without sending anything automatically), and views the reported conversation (knowing every view is logged for accountability).

7. **Reviewing Flagged Listings (Tariq)**
   - **Tariq** opens **Admin Listings** (`/admin/listings`) and clicks **AI Triage** on a flagged listing to see its risk level, policy flags, and suggested explanation.

---

## Story 4: Running the Platform — Admin Teams, Policies, Analytics & Privacy Rights

**The Story:** Behind the scenes, Tariq invites Sadia to join the support team, updates Servyn's terms, checks live platform analytics, and helps Kwame exercise his UK data privacy rights.

1. **Inviting a Support Admin with Gmail-Only Protection (Tariq → Sadia)**
   - **Tariq** opens **Admin Users** (`/admin/admin-users`), tries inviting a non-Gmail address (confirming Servyn blocks it for security), and then invites `qa.supportadmin+clerk_test@gmail.com` with the **Support** role.
   - **Sadia** signs in with `qa.supportadmin+clerk_test@gmail.com` (or opens her invitation link) to join the team.

2. **Seeing Only What Your Admin Role Allows (Tariq vs. Sadia)**
   - **Tariq** (Super Admin) opens `/admin` and sees the **AI Health Briefing** card plus all **4 live charts** (Bookings & Revenue, Support Backlog, Protected Payments, and Onboarding Funnel).
   - **Sadia** (Support Admin) opens `/admin` and sees only Support-related health and backlog data—no payment or revenue charts—and if she tries to visit `/admin/payments` or `/admin/admin-users`, access is blocked.

3. **Updating Terms & Requiring Users to Re-Accept (Tariq → Kwame)**
   - **Tariq** opens **Policies & Fees** (`/admin/policy`), publishes a new policy version that requires everyone to re-accept, and reviews platform fee settings.
   - **Kwame** refreshes `/dashboard`: a clear **Policy Update** popup appears that cannot be skipped until he clicks **Accept**, while his older bookings keep the rules that applied when he booked them.

4. **Response Targets, Playbooks & Categories (Tariq)**
   - **Tariq** visits **SLA Settings** (`/admin/sla`), **Operations Playbooks** (`/admin/ops`), and **Taxonomy** (`/admin/taxonomy`) to review target response times, team guides, and service/product categories.

5. **7-Tab Analytics & CSV Exports (Tariq)**
   - **Tariq** opens **Analytics** (`/admin/analytics`), clicks through all 7 tabs (*Supply*, *Discovery*, *Booking Health*, *Trust*, *Repeat Usage*, *Commerce*, *Search Console*), opens **Metric Definitions**, and downloads a CSV report.

6. **Notification Preferences, Email Previews & Unsubscribe (Kwame & Tariq)**
   - **Kwame** checks the **Notifications Bell** in the navbar, visits `/notifications`, customises email/in-app preferences at `/account/notifications`, and tests `/unsubscribe`.
   - **Tariq** opens **Notification Templates** (`/admin/notification-templates`) to check delivery stats and preview email templates.

7. **Read-Only Impersonation & Account Suspension (Tariq → Kwame)**
   - **Tariq** opens Kwame's profile in **Users** (`/admin/users/[id]`) and clicks **Impersonate (Read-Only)**.
   - **What you should see:** A clear banner shows Tariq is viewing as Kwame in read-only mode (no edits or AI calls allowed, and admin pages stay hidden). Tariq clicks **Stop Impersonating**, then tests suspending and reinstating a test account (confirming `/suspended` shows an appeal notice).

8. **UK GDPR Data Export, Deletion Safety Checks & Audit Log (Kwame → Tariq)**
   - **Kwame** visits **Privacy** (`/account/privacy`) and `/data-sharing`, toggles marketing consent, requests a **Personal Data Export**, and tries **Delete Account** while he still has an open booking or held payment (confirming Servyn stops unsafe deletion and explains why).
   - **Tariq** completes Kwame's export in **Data Rights** (`/admin/data-rights`) and reviews the full **Audit Log** (`/admin/audit`), filtering by person/date and exporting a CSV.

---

## Complete Feature Coverage Matrix

| Feature Area (`feature_list.md`) | Tested In |
|---|---|
| **1. Public Discovery, SEO & Editorial Content** | Story 1 (Steps 1, 3), Story 2 (Step 3) |
| **2. AI Match & Map/Location Search** | Story 1 (Step 5) |
| **3. One-Account Multi-Role Switching & Onboarding** | Story 1 (Steps 2, 3, 5), Story 2 (Steps 1, 2) |
| **4. Service Booking Engine & Vendor Operations** | Story 1 (Steps 4, 6, 7, 9), Story 3 (Steps 1, 3) |
| **5. African Products Marketplace & Seller Operations** | Story 2 (Steps 1–8) |
| **6. Protected Payments, Fees, Waivers & Disputes** | Story 1 (Steps 2, 6, 7), Story 2 (Steps 6, 8, 9), Story 3 (Steps 3, 4), Story 4 (Step 3) |
| **7. Reviews, Messaging, Moderation & Notifications** | Story 1 (Step 8), Story 2 (Steps 5, 8), Story 3 (Steps 2, 6, 7), Story 4 (Step 6) |
| **8. Trust, Safeguarding, Privacy & UK GDPR** | Story 1 (Steps 1, 3), Story 3 (Steps 5, 6), Story 4 (Steps 3, 8) |
| **9. AI Assistants (Profile Coach, Reply Drafts, Summaries)** | Story 1 (Steps 4, 8), Story 2 (Steps 1, 5), Story 3 (Steps 2, 4, 6, 7), Story 4 (Step 2) |
| **10. Admin Command Centre, Team Roles & Operations** | Story 1 (Steps 2, 3, 8), Story 2 (Steps 2, 9), Story 3 (Steps 4–7), Story 4 (Steps 1–8) |
