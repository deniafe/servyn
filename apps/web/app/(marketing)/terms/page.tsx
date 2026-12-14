import type { Metadata } from "next";
import Link from "next/link";
import { LegalPageShell } from "@/components/legal/LegalPageShell";
import { COMPANY_LEGAL } from "@/lib/legal-config";

export const metadata: Metadata = {
  title: "Terms of Service — Servyn",
  description:
    "The agreement between you and SERVYN LTD for using the Servyn marketplace as a customer or vendor.",
};

export default function TermsPage() {
  const { slas } = COMPANY_LEGAL;

  return (
    <LegalPageShell
      eyebrow="UK Marketplace Terms"
      title="Terms of Service"
      subtitle={`The agreement between you and ${COMPANY_LEGAL.legalName} for using the Servyn marketplace, as a customer or as a vendor.`}
      activePath="/terms"
    >
      <section className="rounded-lg border border-line bg-surface p-6 shadow-soft">
        <h2 className="font-serif text-xl font-semibold text-ink">1. About these terms</h2>
        <ol className="mt-3 space-y-2">
          <li>
            <strong>1.1</strong> Servyn is an online marketplace at{" "}
            <span className="font-medium text-ink">{COMPANY_LEGAL.siteDomain}</span> and in our
            apps. It connects people looking for local services and African and Caribbean products (
            <strong>customers</strong>) with independent businesses that provide them (
            <strong>vendors</strong>). It is operated by {COMPANY_LEGAL.legalName}, a company
            registered in {COMPANY_LEGAL.jurisdiction} under company number{" "}
            {COMPANY_LEGAL.companyNumber}, with its registered office at{" "}
            {COMPANY_LEGAL.registeredOffice} (<strong>Servyn</strong>, <strong>we</strong>,{" "}
            <strong>us</strong>).
          </li>
          <li>
            <strong>1.2</strong> These terms apply when you use Servyn in any way. By creating an
            account or making a booking you agree to them. Part A applies to everyone, Part B adds
            terms for customers and Part C adds terms for vendors. Our{" "}
            <Link href="/privacy" className="font-semibold text-leaf-700 hover:underline">
              Privacy Notice
            </Link>
            ,{" "}
            <Link href="/cookies" className="font-semibold text-leaf-700 hover:underline">
              Cookie Policy
            </Link>{" "}
            and{" "}
            <Link href="/refunds" className="font-semibold text-leaf-700 hover:underline">
              Cancellation &amp; Refunds Policy
            </Link>{" "}
            also apply and form part of these terms.
          </li>
          <li>
            <strong>1.3</strong> Please read them carefully. If you do not agree, do not use Servyn.
            You can download or print these terms from the footer of our website.
          </li>
          <li>
            <strong>1.4</strong> Contact us at{" "}
            <a
              href={`mailto:${COMPANY_LEGAL.contactEmail}`}
              className="font-semibold text-leaf-700 hover:underline"
            >
              {COMPANY_LEGAL.contactEmail}
            </a>{" "}
            or through the{" "}
            <Link href="/contact" className="font-semibold text-leaf-700 hover:underline">
              contact page
            </Link>
            .
          </li>
        </ol>
      </section>

      <section className="rounded-lg border border-line bg-surface p-6 shadow-soft space-y-6">
        <p className="text-xs font-bold uppercase tracking-wider text-leaf-700">
          Part A: Terms for all users
        </p>

        <div>
          <h2 className="font-serif text-xl font-semibold text-ink">
            2. What Servyn does and does not do
          </h2>
          <ol className="mt-2 space-y-2">
            <li>
              <strong>2.1</strong> Servyn provides the platform: listings, search, AI Match
              suggestions, messaging, booking, invoicing, protected payment, reviews and support.
            </li>
            <li>
              <strong>2.2</strong>{" "}
              <strong>Vendors provide the services and products, not Servyn.</strong> When a
              customer books a service or buys a product, the contract for that service or product
              is between the customer and the vendor. Servyn is not a party to it, except for the
              Servyn booking fee and where these terms say otherwise. The vendor is responsible for
              performing the contract and for the quality, safety and legality of what they provide.
            </li>
            <li>
              <strong>2.3</strong> Every vendor on Servyn sells in the course of a business (which
              includes sole traders). This means customers who are consumers have the full
              protection of UK consumer law against the vendor.
            </li>
            <li>
              <strong>2.4</strong> We check vendors as described in clause 10.3, but we do not
              supervise their work. A verification badge means we have completed the specific check
              it names on the date shown. It is not a guarantee of the vendor&apos;s work.
            </li>
          </ol>
        </div>

        <div>
          <h2 className="font-serif text-xl font-semibold text-ink">3. Your account</h2>
          <ol className="mt-2 space-y-2">
            <li>
              <strong>3.1</strong> You must be at least 18 and live in the UK to create an account.
            </li>
            <li>
              <strong>3.2</strong> You sign in with Google or any other method we offer. Keep your
              sign-in details secure and tell us straight away at {COMPANY_LEGAL.contactEmail} if
              you think someone else has used your account. You are responsible for activity on your
              account unless it happens because of our failure to keep the platform secure.
            </li>
            <li>
              <strong>3.3</strong> The information you give us must be accurate and kept up to date.
              You may hold one customer account and one vendor account context on your Servyn
              account.
            </li>
          </ol>
        </div>

        <div>
          <h2 className="font-serif text-xl font-semibold text-ink">4. Prices, fees and payment</h2>
          <ol className="mt-2 space-y-2">
            <li>
              <strong>4.1</strong> All prices are in pounds sterling. Prices shown to customers
              include VAT where it applies. {COMPANY_LEGAL.vatStatusText}
            </li>
            <li>
              <strong>4.2 Customer booking fee.</strong> Customers pay a Servyn booking fee of 10%
              of the vendor&apos;s price, or 5% while an active referral reward applies. Our{" "}
              <Link href="/pricing" className="font-semibold text-leaf-700 hover:underline">
                pricing page
              </Link>{" "}
              and checkout show the exact breakdown before you pay.
            </li>
            <li>
              <strong>4.3</strong> Vendors receive 100% of their listed price for each completed
              booking or order. Listing is free. Optional paid plans, such as Multi-Staff Studio at
              £29 per month, are described on our pricing page and are charged only if the vendor
              chooses them.
            </li>
            <li>
              <strong>4.4</strong> Payment card processing is provided by Stripe. We do not see or
              store full card numbers.
            </li>
          </ol>
        </div>

        <div>
          <h2 className="font-serif text-xl font-semibold text-ink">5. Acceptable use</h2>
          <p className="mt-2">
            <strong>5.1</strong> You must not use Servyn to:
          </p>
          <ul className="mt-2 list-disc space-y-1 pl-5">
            <li>break the law, or offer illegal services or products;</li>
            <li>harass, threaten, discriminate against or abuse anyone;</li>
            <li>
              post false, misleading or fake information, including fake reviews, or reviews you
              were paid or rewarded to write;
            </li>
            <li>share another person&apos;s personal information without their permission;</li>
            <li>
              post sexual content, hate speech, or content that promotes violence or self-harm;
            </li>
            <li>send spam, or advertise services outside Servyn in messages;</li>
            <li>
              copy, scrape or harvest data from Servyn, or try to break or test its security without
              our written permission;
            </li>
            <li>pretend to be someone else, or open accounts to get round a suspension.</li>
          </ul>
          <p className="mt-2">
            <strong>5.2</strong> Anyone can report content or behaviour using the Report option or
            by emailing {COMPANY_LEGAL.contactEmail}. We review reports promptly and may remove
            content, restrict features or suspend accounts. We will tell you why unless the law or
            safety reasons prevent it, and you can ask us to review the decision.
          </p>
        </div>

        <div>
          <h2 className="font-serif text-xl font-semibold text-ink">6. Protected payment</h2>
          <ol className="mt-2 space-y-2">
            <li>
              <strong>6.1</strong> When a customer pays for a booking or order, the payment is
              processed by Stripe and held in Stripe until the job is complete. Servyn does not hold
              customer money in its own bank account. Protected payment is a Stripe-processed
              payment arrangement where funds remain held in Stripe until release.
            </li>
            <li>
              <strong>6.2</strong> The vendor appoints Servyn as its limited agent to collect
              payment from the customer through Stripe. Once the customer has paid through Servyn,
              the customer has paid the vendor, and the vendor may not ask the customer for that
              money again.
            </li>
            <li>
              <strong>6.3</strong> Payment is released to the vendor when the customer confirms the
              work is complete, or automatically 48 hours after the vendor marks the booking as
              done, unless the customer reports a problem first under clause 8.
            </li>
            <li>
              <strong>6.4</strong> Refunds are paid to the original payment method.
            </li>
          </ol>
        </div>

        <div>
          <h2 className="font-serif text-xl font-semibold text-ink">
            7. Cancellations and refunds
          </h2>
          <p className="mt-2">
            <strong>7.1</strong> Our{" "}
            <Link href="/refunds" className="font-semibold text-leaf-700 hover:underline">
              Cancellation &amp; Refunds Policy
            </Link>{" "}
            explains how customers and vendors can cancel, what refunds apply, and the statutory
            rights consumers have. Nothing in it or in these terms takes away those statutory
            rights.
          </p>
        </div>

        <div>
          <h2 className="font-serif text-xl font-semibold text-ink">
            8. When something goes wrong between a customer and a vendor
          </h2>
          <ol className="mt-2 space-y-2">
            <li>
              <strong>8.1</strong> Customers should first raise the problem with the vendor through
              Servyn messages. Many issues can be put right quickly.
            </li>
            <li>
              <strong>8.2</strong> If that does not work, the customer can report the problem from
              their dashboard before payment is released (see clause 6.3). This pauses the payout.
            </li>
            <li>
              <strong>8.3</strong> We will acknowledge the report within {slas.disputeAckDays}{" "}
              business day, ask both sides for information, and review the messages, booking record,
              photos and invoice trail. We aim to reach a decision within {slas.disputeDecisionDays}{" "}
              business days.
            </li>
            <li>
              <strong>8.4</strong> Our decision may be to release payment to the vendor, refund the
              customer in full or in part, or ask the vendor to put the work right. We decide fairly
              on the evidence and in line with the customer&apos;s legal rights.
            </li>
            <li>
              <strong>8.5</strong> Our decision decides what happens to money held through protected
              payment. It does not stop either party going to court or using an ADR scheme, and it
              does not limit a consumer&apos;s legal rights against the vendor.
            </li>
          </ol>
        </div>

        <div>
          <h2 className="font-serif text-xl font-semibold text-ink">9. Reviews</h2>
          <ol className="mt-2 space-y-2">
            <li>
              <strong>9.1</strong> Only customers who have completed a booking or received an order
              can review it, within 60 days of completion.
            </li>
            <li>
              <strong>9.2</strong> Reviews must be honest and based on your own experience. Vendors
              must not write reviews of their own business or competitors, offer anything in return
              for a review, or pressure customers to change one.
            </li>
            <li>
              <strong>9.3</strong> We publish all genuine reviews, positive and negative. We remove
              a review only if it breaks clause 5, contains personal information, is about a
              different business, or was not written by a real customer. We do not let vendors pay
              to hide or rank reviews. Vendors can reply publicly once.
            </li>
            <li>
              <strong>9.4</strong> Ratings are calculated from all published reviews for that
              vendor. Sample or illustrative profiles, if shown, are clearly labelled and carry no
              ratings presented as real.
            </li>
          </ol>
        </div>

        <div>
          <h2 className="font-serif text-xl font-semibold text-ink">
            10. How we rank and check listings
          </h2>
          <ol className="mt-2 space-y-2">
            <li>
              <strong>10.1</strong> Search results and AI Match suggestions are ranked by how well a
              listing matches your search, distance from your chosen area, availability, rating and
              number of reviews, how complete the listing is, and verification status. Vendors in
              our Early Adopter programme receive priority placement, and their listings are marked
              accordingly. No vendor can pay to appear above others except through a placement we
              clearly label.
            </li>
            <li>
              <strong>10.2</strong> AI Match suggestions are a starting point. Check the listing,
              reviews and details yourself before booking.
            </li>
            <li>
              <strong>10.3</strong> Before a vendor&apos;s listing goes live we check their
              identity. Depending on the category, we also check business registration, insurance,
              food hygiene registration, Ofsted registration and DBS status. Each badge on a listing
              names the check it represents.
            </li>
          </ol>
        </div>

        <div>
          <h2 className="font-serif text-xl font-semibold text-ink">11. Intellectual property</h2>
          <ol className="mt-2 space-y-2">
            <li>
              <strong>11.1</strong> Servyn, the Servyn name and logo, and the software, design and
              content of the platform belong to {COMPANY_LEGAL.legalName} or its licensors.
            </li>
            <li>
              <strong>11.2</strong> You keep ownership of the photos, listings, reviews and posts
              you upload. You give Servyn a non-exclusive, royalty-free, UK-wide licence to host,
              display, adapt for format and promote that content on Servyn and in our marketing for
              as long as it is on Servyn and for a reasonable period after. You confirm you have the
              right to grant this licence and that your content does not infringe anyone else&apos;s
              rights.
            </li>
          </ol>
        </div>

        <div>
          <h2 className="font-serif text-xl font-semibold text-ink">
            12. Availability of the platform
          </h2>
          <ol className="mt-2 space-y-2">
            <li>
              <strong>12.1</strong> We work to keep Servyn available and secure, but it may be
              unavailable for maintenance or reasons outside our control. We will give notice of
              planned downtime where we can.
            </li>
            <li>
              <strong>12.2</strong> We may change or improve features. If a change significantly
              affects a feature you have paid for, we will tell you in advance and you may cancel
              that paid plan.
            </li>
          </ol>
        </div>

        <div>
          <h2 className="font-serif text-xl font-semibold text-ink">
            13. Suspension and closing accounts
          </h2>
          <ol className="mt-2 space-y-2">
            <li>
              <strong>13.1</strong> You can close your account at any time from your settings, once
              any open bookings or disputes are finished.
            </li>
            <li>
              <strong>13.2</strong> We may suspend or close an account if the user seriously or
              repeatedly breaks these terms, puts others at risk, acts fraudulently, or if the law
              requires it. Where we can, we will warn you first and give you a chance to put things
              right. Vendors have the additional protections in clause 20.
            </li>
          </ol>
        </div>
      </section>

      <section className="rounded-lg border border-line bg-surface p-6 shadow-soft space-y-6">
        <p className="text-xs font-bold uppercase tracking-wider text-leaf-700">
          Part B: Additional terms for customers
        </p>

        <div>
          <h2 className="font-serif text-xl font-semibold text-ink">14. Booking and buying</h2>
          <ol className="mt-2 space-y-2">
            <li>
              <strong>14.1</strong> A booking or order is made when you complete payment and receive
              a confirmation from us. Before you pay, you will see the vendor&apos;s name and
              business status, the main features of the service or product, the total price
              including the booking fee and any delivery charge, the date or delivery time, the
              cancellation terms, and whether your statutory cancellation right applies.
            </li>
            <li>
              <strong>14.2</strong> Give the vendor accurate information they need, such as
              allergies, access details, hair length or the number of guests, be available at the
              agreed time, and treat vendors and their premises with respect.
            </li>
            <li>
              <strong>14.3</strong> Some vendors offer a discount through Servyn chat. Any agreed
              price is shown on the booking before you pay.
            </li>
          </ol>
        </div>

        <div>
          <h2 className="font-serif text-xl font-semibold text-ink">
            15. Our responsibility to you
          </h2>
          <ol className="mt-2 space-y-2">
            <li>
              <strong>15.1</strong> Nothing in these terms limits or excludes our liability for
              death or personal injury caused by our negligence, for fraud or fraudulent
              misrepresentation, or for anything else that cannot be excluded by law.
            </li>
            <li>
              <strong>15.2</strong> If you are a consumer, we are responsible for loss or damage you
              suffer that is a foreseeable result of our breaking these terms or failing to use
              reasonable care and skill in providing the platform. Loss is foreseeable if it was
              obvious it would happen, or if both of us knew it might happen when you made the
              booking. We are not responsible for loss that is not foreseeable.
            </li>
            <li>
              <strong>15.3</strong> We are not responsible for the services or products a vendor
              provides, because the vendor is responsible for them under your contract with the
              vendor (clause 2.2). This does not affect our responsibility for our own failures, for
              example if a fault in our platform caused the problem.
            </li>
            <li>
              <strong>15.4</strong> We provide the platform for domestic and private use. If you are
              a consumer, we are not liable to you for loss of profit, loss of business or business
              interruption.
            </li>
            <li>
              <strong>15.5 Your legal rights.</strong> Nothing in these terms affects your statutory
              rights as a consumer, including your rights under the Consumer Rights Act 2015 and the
              Consumer Contracts (Information, Cancellation and Additional Charges) Regulations
              2013. Citizens Advice can tell you more: citizensadvice.org.uk or 0808 223 1133.
            </li>
          </ol>
        </div>
      </section>

      <section className="rounded-lg border border-line bg-surface p-6 shadow-soft space-y-6">
        <p className="text-xs font-bold uppercase tracking-wider text-leaf-700">
          Part C: Additional terms for vendors
        </p>

        <div>
          <h2 className="font-serif text-xl font-semibold text-ink">
            16. Joining Servyn as a vendor
          </h2>
          <ol className="mt-2 space-y-2">
            <li>
              <strong>16.1</strong> You must be a business (a sole trader, partnership or company)
              operating in the UK, and you confirm you are selling in the course of that business.
            </li>
            <li>
              <strong>16.2</strong> You must complete our onboarding and verification and set up a
              Stripe payout account. We may decline an application; if we do, we will tell you the
              main reason.
            </li>
          </ol>
        </div>

        <div>
          <h2 className="font-serif text-xl font-semibold text-ink">
            17. Your listings and your work
          </h2>
          <ol className="mt-2 space-y-2">
            <li>
              <strong>17.1</strong> Your listings must be accurate and complete, including prices,
              durations, what is included, your service area, availability and any extras. Use your
              own photos or photos you have the right to use.
            </li>
            <li>
              <strong>17.2</strong> You are responsible for having and keeping every licence,
              registration, qualification and insurance your work requires, and for showing them to
              us on request. This includes, where relevant:
              <ul className="mt-2 list-disc space-y-1 pl-5">
                <li>public liability insurance suitable for your work;</li>
                <li>
                  food business registration with your local authority, food hygiene training and
                  allergen information under the Food Information Regulations for catering, cakes
                  and food products;
                </li>
                <li>
                  Ofsted registration (or registration with a childminder agency) for childcare
                  where the law requires it, plus a current enhanced DBS check, paediatric first aid
                  and a written safeguarding policy;
                </li>
                <li>
                  any local authority licence for special treatments such as skin piercing,
                  tattooing or electrolysis;
                </li>
                <li>
                  product safety and labelling rules for goods you sell, including cosmetics
                  regulations for skin and hair products.
                </li>
              </ul>
            </li>
            <li>
              <strong>17.3</strong> You must comply with consumer law, including giving customers
              the information and cancellation rights described in our{" "}
              <Link href="/refunds" className="font-semibold text-leaf-700 hover:underline">
                Cancellation &amp; Refunds Policy
              </Link>
              , performing services with reasonable care and skill, and supplying goods that are of
              satisfactory quality, fit and as described.
            </li>
            <li>
              <strong>17.4</strong> Customer information you receive through Servyn may be used only
              to deliver that booking or order and to keep records the law requires. You are an
              independent controller of that information under UK data protection law.
            </li>
            <li>
              <strong>17.5</strong> For bookings and enquiries that start on Servyn, take payment
              through Servyn. Asking a customer to pay outside Servyn for a booking made on Servyn
              removes their protection and breaks these terms.
            </li>
          </ol>
        </div>

        <div>
          <h2 className="font-serif text-xl font-semibold text-ink">
            18. Payouts, tax and reporting
          </h2>
          <ol className="mt-2 space-y-2">
            <li>
              <strong>18.1</strong> We arrange for payouts to your Stripe account after release
              under clause 6.3. Stripe&apos;s payout timings then apply.
            </li>
            <li>
              <strong>18.2</strong> You are responsible for your own tax, National Insurance and
              VAT. Servyn is a reporting platform operator under the Platform Operators (Due
              Diligence and Reporting Requirements) Regulations 2023, so we collect identity and tax
              details from vendors and report vendor income to HMRC each year. We will give you a
              copy of what we report.
            </li>
          </ol>
        </div>

        <div>
          <h2 className="font-serif text-xl font-semibold text-ink">
            19. Your responsibility to us
          </h2>
          <ol className="mt-2 space-y-2">
            <li>
              <strong>19.1</strong> You will compensate Servyn for losses, claims and reasonable
              costs we suffer because you broke the law or these terms, or because of a claim that
              your listing content infringes someone else&apos;s rights. This does not apply to the
              extent the loss was caused by us.
            </li>
            <li>
              <strong>19.2</strong> Nothing in these terms limits liability for death or personal
              injury caused by negligence, for fraud, or for anything else that cannot be limited by
              law.
            </li>
            <li>
              <strong>19.3</strong> Subject to clause 19.2, Servyn is not liable to vendors for loss
              of profit, revenue, goodwill or business opportunity, or for indirect or consequential
              loss.
            </li>
            <li>
              <strong>19.4</strong> Subject to clause 19.2, Servyn&apos;s total liability to a
              vendor in any 12-month period is limited to the greater of £
              {slas.vendorLiabilityCapGbp} and the fees the vendor paid to Servyn in that period.
            </li>
          </ol>
        </div>

        <div>
          <h2 className="font-serif text-xl font-semibold text-ink">
            20. Fair treatment of vendors
          </h2>
          <ol className="mt-2 space-y-2">
            <li>
              <strong>20.1</strong> We will give you at least 15 days&apos; notice of changes to
              these terms that affect vendors, longer where the change requires you to make
              technical or business changes. You may close your account before the change takes
              effect.
            </li>
            <li>
              <strong>20.2</strong> If we restrict or suspend your listing, we will tell you why at
              the time. If we decide to close your account permanently, we will give you at least 30
              days&apos; notice with reasons, unless you have broken the law, put customers at risk,
              repeatedly broken these terms, or the law requires us to act immediately.
            </li>
            <li>
              <strong>20.3</strong> You can challenge any decision about your account through our
              vendor complaints process by emailing {COMPANY_LEGAL.contactEmail} with{" "}
              <em>Vendor complaint</em> in the subject. We will acknowledge it within{" "}
              {slas.vendorComplaintAckDays} business days and give a reasoned response within{" "}
              {slas.vendorComplaintDecisionDays} business days. If that does not resolve it, we are
              willing to use mediation in good faith.
            </li>
          </ol>
        </div>
      </section>

      <section className="rounded-lg border border-line bg-surface p-6 shadow-soft space-y-6">
        <p className="text-xs font-bold uppercase tracking-wider text-leaf-700">Part D: General</p>

        <div>
          <h2 className="font-serif text-xl font-semibold text-ink">21. Complaints about Servyn</h2>
          <ol className="mt-2 space-y-2">
            <li>
              <strong>21.1</strong> Tell us at {COMPANY_LEGAL.contactEmail}. We will acknowledge
              your complaint within {slas.userComplaintAckDays} business days and aim to resolve it
              within {slas.userComplaintResolveDays} days.
            </li>
            <li>
              <strong>21.2</strong> Complaints about how we use personal information are handled
              under our{" "}
              <Link href="/privacy" className="font-semibold text-leaf-700 hover:underline">
                Privacy Notice
              </Link>
              .
            </li>
            <li>
              <strong>21.3</strong> If we cannot resolve a complaint, we will give you our final
              response in writing.
            </li>
            <li>
              <strong>21.4</strong> {COMPANY_LEGAL.adrStatusText}
            </li>
          </ol>
        </div>

        <div>
          <h2 className="font-serif text-xl font-semibold text-ink">22. Changes to these terms</h2>
          <ol className="mt-2 space-y-2">
            <li>
              <strong>22.1</strong> We may change these terms to reflect the law, how Servyn works
              or the services we offer. We will tell customers about significant changes by email or
              a notice on the site at least 30 days before they take effect, and vendors as set out
              in clause 20.1.
            </li>
            <li>
              <strong>22.2</strong> The version that applied when you made a booking continues to
              govern that booking.
            </li>
          </ol>
        </div>

        <div>
          <h2 className="font-serif text-xl font-semibold text-ink">
            23. Events outside our control
          </h2>
          <p className="mt-2">
            <strong>23.1</strong> We are not responsible for delays or failures caused by events
            outside our reasonable control, such as major outages of third-party providers, severe
            weather or industrial action. If this happens we will tell you, keep the effect as small
            as we can, and make sure any affected customer gets a full refund for anything not
            provided.
          </p>
        </div>

        <div>
          <h2 className="font-serif text-xl font-semibold text-ink">24. Other important terms</h2>
          <ol className="mt-2 space-y-2">
            <li>
              <strong>24.1</strong> We may transfer our rights and obligations under these terms to
              another organisation. We will make sure your rights are not reduced. You may not
              transfer your account without our written consent.
            </li>
            <li>
              <strong>24.2</strong> These terms and the documents they refer to are the whole
              agreement between you and us about using Servyn.
            </li>
            <li>
              <strong>24.3</strong> If a court decides part of these terms is unlawful, the rest
              stays in force.
            </li>
            <li>
              <strong>24.4</strong> If we do not enforce a right straight away, we can still enforce
              it later.
            </li>
            <li>
              <strong>24.5</strong> Nobody other than you and Servyn has any right to enforce these
              terms under the Contracts (Rights of Third Parties) Act 1999, except that a vendor may
              rely on clause 6.2.
            </li>
          </ol>
        </div>

        <div>
          <h2 className="font-serif text-xl font-semibold text-ink">
            25. Governing law and courts
          </h2>
          <ol className="mt-2 space-y-2">
            <li>
              <strong>25.1</strong> These terms are governed by the law of{" "}
              {COMPANY_LEGAL.jurisdiction}.
            </li>
            <li>
              <strong>25.2</strong> If you are a consumer, you can bring legal proceedings in the
              courts of {COMPANY_LEGAL.jurisdiction}. If you live in Scotland you can also bring
              proceedings in Scotland, and if you live in Northern Ireland you can also bring
              proceedings in Northern Ireland. You keep any protection given to you by the mandatory
              law of the part of the UK where you live.
            </li>
            <li>
              <strong>25.3</strong> If you are a vendor, the courts of {COMPANY_LEGAL.jurisdiction}{" "}
              have exclusive jurisdiction.
            </li>
          </ol>
        </div>

        <div>
          <h2 className="font-serif text-xl font-semibold text-ink">26. Contact</h2>
          <p className="mt-2">
            {COMPANY_LEGAL.legalName}, {COMPANY_LEGAL.registeredOffice}. Email{" "}
            <a
              href={`mailto:${COMPANY_LEGAL.contactEmail}`}
              className="font-semibold text-leaf-700 hover:underline"
            >
              {COMPANY_LEGAL.contactEmail}
            </a>
            . Company number {COMPANY_LEGAL.companyNumber}.
          </p>
        </div>
      </section>
    </LegalPageShell>
  );
}
