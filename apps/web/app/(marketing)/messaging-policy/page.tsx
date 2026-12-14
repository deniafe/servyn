import Link from "next/link";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Messaging policy — Servyn",
  description:
    "How Servyn handles messages between customers, vendors and sellers — privacy, retention, reporting and blocking.",
  alternates: { canonical: "/messaging-policy" },
};

export default function MessagingPolicyPage() {
  return (
    <div className="mx-auto max-w-[720px] px-6 py-12">
      <p className="mb-2 text-[11px] font-bold uppercase tracking-[0.14em] text-leaf-700">
        Legal &amp; policies
      </p>
      <h1 className="mb-6 font-serif text-[2rem] font-semibold leading-tight text-ink">
        Messaging policy
      </h1>

      <div className="space-y-8 text-[14px] leading-[1.75] text-ink-2">
        <section>
          <h2 className="mb-2 font-serif text-[1.2rem] font-semibold text-ink">
            What conversations are
          </h2>
          <p>
            Messages on Servyn are scoped to a booking or an order. When you book a service, a
            private conversation is created between you and the vendor. When you place an order, a
            private conversation is created between you and the seller. There are no open group
            chats or direct messages outside of a booking or order context.
          </p>
        </section>

        <section>
          <h2 className="mb-2 font-serif text-[1.2rem] font-semibold text-ink">
            Privacy
          </h2>
          <p>
            Messages are private to the two participants — the customer and the vendor or seller.
            Servyn moderators can read a reported conversation only when a report has been filed
            against it, and all such accesses are logged with the moderator&apos;s identity and
            timestamp.
          </p>
        </section>

        <section>
          <h2 className="mb-2 font-serif text-[1.2rem] font-semibold text-ink">
            Message retention
          </h2>
          <p>
            Messages in completed or cancelled bookings and orders are retained for{" "}
            <strong className="text-ink">90 days</strong> after the booking or order is
            completed or cancelled. After this period, the content of each message is
            deleted (the message body is removed). The fact that a conversation and messages
            existed is retained for audit and dispute purposes.
          </p>
          <p className="mt-3">
            Retention is extended when:
          </p>
          <ul className="mt-2 list-inside list-disc space-y-1">
            <li>An open dispute exists for the linked booking or order.</li>
            <li>A safeguarding report has been filed for the linked booking.</li>
            <li>Servyn moderation has placed an administrative hold.</li>
          </ul>
          <p className="mt-3">
            Safeguarding-related conversations may be retained for up to seven years in line with
            safeguarding best practice.
          </p>
        </section>

        <section>
          <h2 className="mb-2 font-serif text-[1.2rem] font-semibold text-ink">
            How to report a conversation
          </h2>
          <p>
            You can report a conversation or a message using the{" "}
            <Link href="/report?kind=message" className="text-leaf-700 underline underline-offset-2">
              report form
            </Link>{" "}
            or the info button inside the conversation. When you report a message, the conversation
            is held and will not be automatically deleted until our moderation team has reviewed it.
          </p>
        </section>

        <section>
          <h2 className="mb-2 font-serif text-[1.2rem] font-semibold text-ink">
            Blocking
          </h2>
          <p>
            You can block another user from your{" "}
            <Link href="/account/privacy" className="text-leaf-700 underline underline-offset-2">
              Privacy settings
            </Link>
            . Blocking a user prevents them from messaging you and from creating new bookings or
            orders with you. Existing bookings are not automatically cancelled — if you need help
            with an existing booking, please{" "}
            <Link href="/contact" className="text-leaf-700 underline underline-offset-2">
              contact support
            </Link>
            .
          </p>
          <p className="mt-3">
            If you block someone, they will not be notified. They will only learn they are blocked
            if they try to message you or book you.
          </p>
        </section>

        <section>
          <h2 className="mb-2 font-serif text-[1.2rem] font-semibold text-ink">
            Admin access
          </h2>
          <p>
            Servyn moderators may read the content of a conversation only when it has been
            reported, is linked to an open dispute, or is subject to a safeguarding investigation.
            Every access is logged with the moderator&apos;s account and the time of access.
            Moderators may redact (permanently remove) messages that violate our policies.
          </p>
        </section>

        <section>
          <h2 className="mb-2 font-serif text-[1.2rem] font-semibold text-ink">
            Your rights
          </h2>
          <p>
            Under UK GDPR, you have the right to request erasure of your personal data. For
            message data, this is handled automatically by the 90-day retention schedule described
            above. For other personal data, see our{" "}
            <Link href="/privacy" className="text-leaf-700 underline underline-offset-2">
              Privacy policy
            </Link>
            .
          </p>
        </section>

        <p className="border-t border-line pt-6 text-[12.5px] text-mut">
          Last updated December 2026. Questions? Email{" "}
          <a href="mailto:privacy@servyn.co.uk" className="text-leaf-700 underline underline-offset-2">
            privacy@servyn.co.uk
          </a>
          .
        </p>
      </div>
    </div>
  );
}
