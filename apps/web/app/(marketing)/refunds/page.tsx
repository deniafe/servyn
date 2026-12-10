import type { Metadata } from "next";
import Link from "next/link";
import { LegalPageShell } from "@/components/legal/LegalPageShell";
import { COMPANY_LEGAL } from "@/lib/legal-config";

export const metadata: Metadata = {
  title: "Cancellation & Refunds Policy — Servyn",
  description:
    "How to cancel a booking or order on Servyn, what you get back, and the UK statutory rights you always keep.",
};

const CCR_EXCEPTIONS = [
  {
    exception: "Catering or leisure services for a specific date or period",
    examples:
      "Event catering, DJs and MCs, event decoration and some event hire booked for a particular date. The listing will say if this applies. Section 4 still applies.",
  },
  {
    exception: "Goods made to your specifications or clearly personalised",
    examples:
      "Custom tailoring, made-to-measure outfits, fabric cut to your length, personalised cakes.",
  },
  {
    exception: "Goods that go off quickly",
    examples: "Fresh food, cakes, small chops.",
  },
  {
    exception: "Sealed goods not suitable for return for health or hygiene reasons once unsealed",
    examples: "Shea butter, black soap, hair oils and other cosmetics once opened.",
  },
  {
    exception: "Services fully provided at your request",
    examples:
      "A completed appointment where you asked for it to be provided within 14 days (section 3.2).",
  },
] as const;

export default function RefundsPolicyPage() {
  const { slas } = COMPANY_LEGAL;

  return (
    <LegalPageShell
      eyebrow="Policies & Protections"
      title="Cancellation & Refunds Policy"
      subtitle="How to cancel a booking or order, what you get back, and the UK statutory rights you always keep."
      activePath="/refunds"
    >
      <section className="rounded-lg border border-line bg-surface p-6 shadow-soft space-y-2">
        <h2 className="font-serif text-xl font-semibold text-ink">1. Who your contract is with</h2>
        <p>
          When you book a service or buy a product on Servyn, your contract for that service or
          product is with the vendor, an independent business. {COMPANY_LEGAL.legalName} (company
          number {COMPANY_LEGAL.companyNumber}) runs the marketplace, collects your payment through
          Stripe and holds it under protected payment until the job is done.
        </p>
        <p>
          Every vendor on Servyn sells in the course of a business, so if you are booking or buying
          for personal use, UK consumer law protects you.
        </p>
      </section>

      <section className="rounded-lg border border-line bg-surface p-6 shadow-soft space-y-4">
        <h2 className="font-serif text-xl font-semibold text-ink">2. Your legal rights</h2>
        <p>Nothing in this policy takes away or reduces your statutory rights. In summary:</p>
        <div>
          <h3 className="font-semibold text-ink">2.1 Services (Consumer Rights Act 2015)</h3>
          <ul className="mt-2 list-disc space-y-1 pl-5">
            <li>The vendor must carry out the service with reasonable care and skill.</li>
            <li>
              What the vendor tells you about the service, in the listing or in chat, is binding if
              you rely on it.
            </li>
            <li>
              If no price or time was agreed, the price must be reasonable and the work done within
              a reasonable time.
            </li>
            <li>
              If the service is not done properly, you can ask the vendor to put it right at no cost
              to you. If that is not possible or does not happen within a reasonable time, you can
              ask for some or all of your money back.
            </li>
          </ul>
        </div>
        <div>
          <h3 className="font-semibold text-ink">2.2 Products (Consumer Rights Act 2015)</h3>
          <ul className="mt-2 list-disc space-y-1 pl-5">
            <li>Goods must be of satisfactory quality, fit for purpose and as described.</li>
            <li>
              If they are faulty, you can reject them and get a full refund within 30 days of
              delivery.
            </li>
            <li>
              After 30 days, or if you prefer, you can ask for a repair or replacement. If that
              fails, you can get a refund or a price reduction. Within the first six months, it is
              presumed the fault was there on delivery unless the vendor proves otherwise.
            </li>
          </ul>
          <p className="mt-2 text-xs text-mut">
            Citizens Advice can explain your rights: citizensadvice.org.uk or 0808 223 1133.
          </p>
        </div>
      </section>

      <section className="rounded-lg border border-line bg-surface p-6 shadow-soft space-y-4">
        <h2 className="font-serif text-xl font-semibold text-ink">
          3. Your 14-day right to cancel
        </h2>
        <p>
          Because you book online, the Consumer Contracts (Information, Cancellation and Additional
          Charges) Regulations 2013 usually give you 14 days to cancel without giving a reason.
        </p>
        <div>
          <h3 className="font-semibold text-ink">3.1 Services</h3>
          <p className="mt-1">
            You can cancel within 14 days of the day your booking is confirmed. If you cancel within
            that time and the service has not started, you get a full refund, including the Servyn
            booking fee.
          </p>
        </div>
        <div>
          <h3 className="font-semibold text-ink">
            3.2 If you want the service to start within 14 days
          </h3>
          <p className="mt-1">
            Most appointments on Servyn take place within 14 days of booking. At checkout we ask you
            to confirm that you want the service to start before the 14 days end. If you confirm:
          </p>
          <ul className="mt-1.5 list-disc space-y-1 pl-5">
            <li>you can still cancel before the appointment (see section 4.2);</li>
            <li>
              if you cancel after the service has started, you pay for the part already provided;
            </li>
            <li>
              once the service has been fully provided, the 14-day right to cancel ends, because you
              asked for it to be completed within that period. Your rights in section 2 still apply.
            </li>
          </ul>
        </div>
        <div>
          <h3 className="font-semibold text-ink">3.3 Products</h3>
          <p className="mt-1">
            You can cancel an order from the moment you place it until 14 days after the day you
            receive the goods, and then have a further 14 days to send them back. We refund the
            price and standard delivery cost within 14 days of the vendor receiving the goods, or of
            you providing evidence you have sent them, whichever is sooner. Unless faulty or free
            returns are offered, you pay the return postage.
          </p>
        </div>
        <div>
          <h3 className="font-semibold text-ink">3.4 When the 14-day right does not apply</h3>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-line bg-surface-2 text-ink">
                  <th className="px-3 py-2 font-semibold">Exception</th>
                  <th className="px-3 py-2 font-semibold">Examples on Servyn</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {CCR_EXCEPTIONS.map((item) => (
                  <tr key={item.exception} className="align-top">
                    <td className="px-3 py-2.5 font-medium text-ink">{item.exception}</td>
                    <td className="px-3 py-2.5 text-ink-2">{item.examples}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-2 text-xs text-mut">
            These exceptions affect only the 14-day right to cancel. If goods are faulty or a
            service is not done properly, your rights in section 2 still apply.
          </p>
        </div>
      </section>

      <section className="rounded-lg border border-line bg-surface p-6 shadow-soft space-y-4">
        <h2 className="font-serif text-xl font-semibold text-ink">
          4. Servyn&apos;s booking cancellation rules
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs sm:text-sm">
            <thead>
              <tr className="border-b border-line bg-surface-2 text-ink">
                <th className="px-3 py-2 font-semibold">When you cancel</th>
                <th className="px-3 py-2 font-semibold">What you get back</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              <tr className="align-top">
                <td className="px-3 py-2.5 font-medium text-ink">
                  48 hours or more before the appointment
                </td>
                <td className="px-3 py-2.5 text-ink-2">
                  100% of what you paid, including the Servyn booking fee
                </td>
              </tr>
              <tr className="align-top">
                <td className="px-3 py-2.5 font-medium text-ink">
                  Between 24 and 48 hours before the appointment
                </td>
                <td className="px-3 py-2.5 text-ink-2">50% of what you paid</td>
              </tr>
              <tr className="align-top">
                <td className="px-3 py-2.5 font-medium text-ink">
                  Less than 24 hours before, or not attending
                </td>
                <td className="px-3 py-2.5 text-ink-2">
                  No automatic refund. You can ask for a review if there was an emergency, such as
                  illness, bereavement or a travel disruption you could not avoid; we will decide
                  fairly on what you tell us.
                </td>
              </tr>
              <tr className="align-top">
                <td className="px-3 py-2.5 font-medium text-ink">
                  The vendor cancels or does not turn up
                </td>
                <td className="px-3 py-2.5 text-ink-2">
                  100% of what you paid, always, plus help finding another vendor
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <p className="text-xs text-mut">
          Times are measured from the start of the appointment in UK time. A cancellation made
          exactly 48 hours before counts as 48 hours or more; one made exactly 24 hours before
          counts as between 24 and 48 hours.
        </p>
        <div>
          <h3 className="font-semibold text-ink">4.2 How the rules work with your legal rights</h3>
          <ul className="mt-1.5 list-disc space-y-1 pl-5">
            <li>
              If you cancel within your 14-day cancellation period and the service has not started,
              you get a full refund even if the table above shows a lower amount, unless an
              exception in section 3.4 applies.
            </li>
            <li>
              If you asked for the service to start within 14 days and cancel after it has started,
              you pay only for what has been provided.
            </li>
            <li>
              In every case, you will never be charged more than the law allows, and any charge
              reflects the vendor&apos;s genuine loss from a late cancellation.
            </li>
          </ul>
        </div>
        <div>
          <h3 className="font-semibold text-ink">4.3 Rescheduling</h3>
          <p className="mt-1">
            You can ask to move an appointment through Servyn messages. If the vendor agrees and you
            reschedule 24 hours or more before the original time, there is no charge.
          </p>
        </div>
      </section>

      <section className="rounded-lg border border-line bg-surface p-6 shadow-soft space-y-4">
        <div>
          <h2 className="font-serif text-xl font-semibold text-ink">
            5. Cancelling a product order
          </h2>
          <ul className="mt-2 list-disc space-y-1 pl-5">
            <li>Before dispatch: cancel from your dashboard and receive a full refund.</li>
            <li>
              After dispatch: use your 14-day right in section 3.3, unless an exception in section
              3.4 applies.
            </li>
            <li>
              Damaged, faulty or wrong items: report them from your dashboard with photos as soon as
              you can, ideally within 48 hours of delivery, so we can pause payment to the seller.
              Reporting later does not affect your 30-day right to reject faulty goods.
            </li>
          </ul>
        </div>

        <div>
          <h2 className="font-serif text-xl font-semibold text-ink">
            6. If something goes wrong with a service or product
          </h2>
          <ol className="mt-2 list-decimal space-y-1.5 pl-5">
            <li>Message the vendor through Servyn. Most problems are fixed this way.</li>
            <li>
              If not, report the problem from your dashboard before payment is released. Payment is
              released when you confirm completion or 48 hours after the vendor marks the job done,
              so report within that window where you can. Reporting pauses the payout.
            </li>
            <li>
              We will acknowledge your report within {slas.disputeAckDays} business day and ask both
              of you for information, such as photos, messages and the invoice.
            </li>
            <li>
              We aim to decide within {slas.disputeDecisionDays} business days. We may refund you in
              full or in part, ask the vendor to put the work right, or release payment to the
              vendor if the service was provided as agreed.
            </li>
            <li>
              If payment has already been released, contact us anyway. Your rights in section 2
              continue against the vendor, and we will help you contact them.
            </li>
          </ol>
        </div>

        <div>
          <h2 className="font-serif text-xl font-semibold text-ink">
            7. How and when refunds are paid
          </h2>
          <ul className="mt-2 list-disc space-y-1 pl-5">
            <li>Refunds go back to the card or payment method you used.</li>
            <li>
              We process refunds within {slas.refundProcessDays} business days of the decision, and
              always within 14 days where the law requires it.
            </li>
            <li>
              Your bank may then take 5 to 10 business days to show the money in your account.
            </li>
            <li>
              When a booking or order is refunded in full, the Servyn booking fee is refunded too.
              For partial refunds, the booking fee is refunded in the same proportion.
            </li>
          </ul>
        </div>

        <div>
          <h2 className="font-serif text-xl font-semibold text-ink">8. How to cancel</h2>
          <ul className="mt-2 list-disc space-y-1 pl-5">
            <li>
              Use <strong>Cancel booking</strong> or <strong>Cancel order</strong> in your{" "}
              <Link href="/dashboard" className="font-semibold text-leaf-700 hover:underline">
                dashboard
              </Link>
              , or
            </li>
            <li>email {COMPANY_LEGAL.contactEmail} with your booking reference, or</li>
            <li>
              use the model cancellation form below, or any other clear statement that you want to
              cancel.
            </li>
          </ul>
          <p className="mt-1.5 text-xs text-mut">
            You do not have to give a reason. To meet the 14-day deadline, send your cancellation
            before the period ends.
          </p>
        </div>
      </section>

      <section className="rounded-lg border border-line bg-surface p-6 shadow-soft space-y-3">
        <h2 className="font-serif text-xl font-semibold text-ink">9. Model cancellation form</h2>
        <p className="text-xs text-mut">
          Complete and return this form only if you want to cancel the contract.
        </p>
        <div className="rounded-md border border-line bg-surface-2 p-4 text-xs leading-relaxed text-ink-2">
          <p>
            To: {COMPANY_LEGAL.legalName} on behalf of [vendor name],{" "}
            {COMPANY_LEGAL.registeredOffice}, {COMPANY_LEGAL.contactEmail}
          </p>
          <p className="mt-2">
            I/We hereby give notice that I/We cancel my/our contract of sale of the following goods
            / for the supply of the following service: _________________________________
          </p>
          <p className="mt-1.5">Ordered on / received on: _________________________________</p>
          <p className="mt-1.5">Booking or order reference: _________________________________</p>
          <p className="mt-1.5">Name of consumer(s): _________________________________</p>
          <p className="mt-1.5">Address of consumer(s): _________________________________</p>
          <p className="mt-1.5">
            Signature of consumer(s) (only if this form is sent on paper): _____________________
          </p>
          <p className="mt-1.5">Date: _____________________</p>
        </div>
      </section>

      <section className="rounded-lg border border-line bg-surface p-6 shadow-soft space-y-4">
        <div>
          <h2 className="font-serif text-xl font-semibold text-ink">
            10. Vendors: your obligations
          </h2>
          <ul className="mt-2 list-disc space-y-1 pl-5">
            <li>
              Honour this policy and your customers&apos; statutory rights for every booking and
              order made through Servyn.
            </li>
            <li>
              State clearly in your listing if an exception in section 3.4 applies, such as
              perishable food, opened cosmetics or a fixed-date event service.
            </li>
            <li>
              If you have to cancel, do it through Servyn as early as possible. The customer is
              refunded in full. Repeated cancellations or no-shows may lead to your listing being
              restricted.
            </li>
            <li>Respond to problem reports within 2 business days.</li>
          </ul>
        </div>
        <div>
          <h2 className="font-serif text-xl font-semibold text-ink">
            11. Complaints and further help
          </h2>
          <p className="mt-1">
            If you are unhappy with how we handled a cancellation or refund, email{" "}
            <a
              href={`mailto:${COMPANY_LEGAL.contactEmail}`}
              className="font-semibold text-leaf-700 hover:underline"
            >
              {COMPANY_LEGAL.contactEmail}
            </a>{" "}
            with <em>Complaint</em> in the subject. Our complaints process is set out in clause 21
            of our{" "}
            <Link href="/terms" className="font-semibold text-leaf-700 hover:underline">
              Terms of Service
            </Link>
            . This policy is governed by the law of {COMPANY_LEGAL.jurisdiction}; if you live in
            Scotland or Northern Ireland, you keep the protection of the law where you live.
          </p>
        </div>
      </section>
    </LegalPageShell>
  );
}
