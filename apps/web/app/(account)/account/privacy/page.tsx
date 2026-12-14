import "server-only";
import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Shield, Cookie, BellOff, Users, Download, Trash2 } from "lucide-react";
import { requireAuth } from "@/lib/auth";
import { getDb } from "@servyn/db";
import { createMessagingRepository } from "@servyn/domain-messaging";
import { CookiePreferencesTrigger } from "@/components/home/CookiePreferencesTrigger";
import { MarketingConsentToggle } from "@/components/account/MarketingConsentToggle";
import type { Metadata } from "next";

export const metadata: Metadata = {
  robots: "noindex",
  title: "Privacy settings — Servyn",
};

async function PrivacyContent() {
  const session = await requireAuth();
  if (!session) redirect("/sign-in");

  const userId = session.identity.user.id as string;
  const db = getDb();
  const blocks = await createMessagingRepository(db).findBlocksByBlocker(userId);
  const marketingOptIn = session.identity.customerProfile?.marketingOptIn ?? false;

  return (
    <div className="mx-auto max-w-[700px]">
      <div className="mb-8">
        <p className="mb-1 text-[11px] font-bold uppercase tracking-[0.14em] text-leaf-700">
          Account
        </p>
        <h1 className="font-serif text-[1.6rem] font-semibold text-ink">
          Privacy &amp; blocked users
        </h1>
        <p className="mt-1 text-[13.5px] text-mut">
          Manage who can contact you and how your data is used.
        </p>
      </div>

      <div className="space-y-5">
        {/* Blocked users */}
        <section className="rounded-lg border border-line bg-surface p-6 shadow-soft">
          <div className="flex items-center gap-3">
            <div className="flex size-10 shrink-0 items-center justify-center rounded-md bg-leaf-50">
              <Users className="size-5 text-leaf-700" aria-hidden="true" />
            </div>
            <div className="flex-1">
              <h2 className="font-serif text-base font-semibold text-ink">Blocked users</h2>
              <p className="text-[13px] text-mut">
                Blocked users cannot message you or create new bookings with you.
              </p>
            </div>
            {blocks.length > 0 && (
              <span className="rounded-full bg-blush px-2.5 py-0.5 text-[11.5px] font-semibold text-blush-d">
                {blocks.length}
              </span>
            )}
          </div>
          <div className="mt-4">
            <Link
              href="/account/blocked"
              className="inline-flex items-center rounded-full border border-line-2 px-4 py-2 text-[12.5px] font-semibold text-ink-2 transition-colors hover:border-leaf-500 hover:bg-leaf-50"
            >
              {blocks.length === 0 ? "Manage blocked users" : `Manage ${blocks.length} blocked user${blocks.length === 1 ? "" : "s"}`}
            </Link>
          </div>
        </section>

        {/* Cookie preferences */}
        <section className="rounded-lg border border-line bg-surface p-6 shadow-soft">
          <div className="flex items-center gap-3">
            <div className="flex size-10 shrink-0 items-center justify-center rounded-md bg-gold-50">
              <Cookie className="size-5 text-gold-600" aria-hidden="true" />
            </div>
            <div>
              <h2 className="font-serif text-base font-semibold text-ink">Cookie preferences</h2>
              <p className="text-[13px] text-mut">
                Control which cookies and analytics tools are active.
              </p>
            </div>
          </div>
          <div className="mt-4">
            <CookiePreferencesTrigger
              label="Manage cookie preferences"
              className="cursor-pointer rounded-full border border-line-2 px-4 py-2 text-[12.5px] font-semibold text-ink-2 transition-colors hover:border-leaf-500 hover:bg-leaf-50"
            />
          </div>
        </section>

        {/* Marketing consent */}
        <section className="rounded-lg border border-line bg-surface p-6 shadow-soft">
          <div className="flex items-center gap-3">
            <div className="flex size-10 shrink-0 items-center justify-center rounded-md bg-sky">
              <BellOff className="size-5 text-sky-d" aria-hidden="true" />
            </div>
            <div className="flex-1">
              <h2 className="font-serif text-base font-semibold text-ink">Marketing emails</h2>
              <p className="text-[13px] text-mut">
                News, promotions, and tips from Servyn. You will always receive transactional
                emails (booking confirmations, payment receipts).
              </p>
            </div>
          </div>
          <div className="mt-4">
            <MarketingConsentToggle initialValue={marketingOptIn} />
          </div>
        </section>

        {/* Your data */}
        <section className="rounded-lg border border-line bg-surface p-6 shadow-soft">
          <div className="flex items-center gap-3">
            <div className="flex size-10 shrink-0 items-center justify-center rounded-md bg-leaf-50">
              <Download className="size-5 text-leaf-700" aria-hidden="true" />
            </div>
            <div>
              <h2 className="font-serif text-base font-semibold text-ink">Your data</h2>
              <p className="text-[13px] text-mut">
                Download a copy of your data or ask us to delete your account.
              </p>
            </div>
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            <Link
              href="/account/data-export"
              className="inline-flex items-center gap-1.5 rounded-full border border-line-2 px-4 py-2 text-[12.5px] font-semibold text-ink-2 transition-colors hover:border-leaf-500 hover:bg-leaf-50"
            >
              <Download className="size-3.5" aria-hidden="true" />
              Download my data
            </Link>
            <Link
              href="/account/delete"
              className="inline-flex items-center gap-1.5 rounded-full border border-line-2 px-4 py-2 text-[12.5px] font-semibold text-ink-2 transition-colors hover:border-leaf-500 hover:bg-leaf-50"
            >
              <Trash2 className="size-3.5" aria-hidden="true" />
              Delete my account
            </Link>
          </div>
        </section>

        {/* Privacy policy link */}
        <div className="rounded-lg border border-line bg-surface-2 p-4">
          <div className="flex items-center gap-2 text-[13px]">
            <Shield className="size-4 shrink-0 text-mut" aria-hidden="true" />
            <span className="text-mut">
              For more about how we handle your data, see our{" "}
              <Link href="/privacy" className="text-leaf-700 underline underline-offset-2">
                Privacy policy
              </Link>{" "}
              and{" "}
              <Link href="/messaging-policy" className="text-leaf-700 underline underline-offset-2">
                Messaging policy
              </Link>
              .
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function AccountPrivacyPage() {
  return (
    <Suspense fallback={<div className="mx-auto max-w-[700px] h-96 rounded-lg bg-surface" />}>
      <PrivacyContent />
    </Suspense>
  );
}
