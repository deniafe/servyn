import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { CheckCircle, Clock, AlertTriangle } from "lucide-react";
import { requireRole } from "@/lib/auth";
import { getDb } from "@servyn/db";
import { getStripeClient } from "@/lib/stripe";
import { createConnectService } from "@/lib/connect-service";

export const metadata: Metadata = {
  title: "Payment setup — Servyn Vendor",
  robots: { index: false, follow: false },
};

async function ReturnContent() {
  const gate = await requireRole("vendor", { requireMfa: true, returnTo: "/vendor/connect" });
  if (!gate.allowed) return null;

  const vendor = gate.session.identity.vendorProfile;
  if (!vendor?.stripeAccountId) {
    return (
      <div className="mx-auto max-w-[560px] rounded-lg border border-line bg-surface p-6 shadow-soft">
        <span className="inline-flex items-center rounded-full bg-blush px-3 py-0.5 text-[11.5px] font-semibold text-blush-d">
          <AlertTriangle className="mr-1.5 size-3.5" aria-hidden="true" />
          Setup incomplete
        </span>
        <h1 className="mt-3 font-serif text-[1.4rem] font-semibold text-ink">
          Account not found
        </h1>
        <p className="mt-2 text-[13.5px] text-ink-2">
          It looks like your Stripe account wasn&apos;t linked. Please try setting up payments
          again.
        </p>
        <Link
          href="/vendor/connect"
          className="mt-5 inline-flex items-center gap-2 rounded-full bg-linear-to-b from-grad-gold-1 to-grad-gold-2 px-5 py-2.5 text-[13.5px] font-semibold text-gold-ink shadow-gold"
        >
          Try again
        </Link>
      </div>
    );
  }

  // Fetch live status from Stripe
  let chargesEnabled = false;
  let payoutsEnabled = false;
  let detailsSubmitted = false;
  try {
    const stripe = getStripeClient();
    const connectSvc = createConnectService(stripe, getDb());
    const status = await connectSvc.retrieveAccountStatus(vendor.stripeAccountId);
    chargesEnabled = status.chargesEnabled;
    payoutsEnabled = status.payoutsEnabled;
    detailsSubmitted = status.detailsSubmitted;
    // Update DB cache (fire-and-forget)
    connectSvc.updateCachedConnectStatus(vendor.id as string, status).catch(() => undefined);
  } catch {
    // Fall back to cached values if Stripe API fails
    chargesEnabled = vendor.connectChargesEnabled ?? false;
    payoutsEnabled = vendor.connectPayoutsEnabled ?? false;
    detailsSubmitted = vendor.connectDetailsSubmitted ?? false;
  }

  if (chargesEnabled && payoutsEnabled) {
    return (
      <div className="mx-auto max-w-[560px] rounded-lg border border-leaf-200 bg-leaf-50 p-6 shadow-soft">
        <span className="inline-flex items-center rounded-full bg-mint px-3 py-0.5 text-[11.5px] font-semibold text-mint-d">
          <CheckCircle className="mr-1.5 size-3.5" aria-hidden="true" />
          Payments active
        </span>
        <h1 className="mt-3 font-serif text-[1.4rem] font-semibold text-ink">
          You&apos;re all set
        </h1>
        <p className="mt-2 text-[13.5px] text-ink-2">
          Your Stripe account is connected and verified. Customers can now pay through Servyn and
          you&apos;ll receive payouts after service completion.
        </p>
        <Link
          href="/vendor"
          className="mt-5 inline-flex items-center gap-2 rounded-full bg-linear-to-b from-grad-gold-1 to-grad-gold-2 px-5 py-2.5 text-[13.5px] font-semibold text-gold-ink shadow-gold"
        >
          Go to dashboard
        </Link>
      </div>
    );
  }

  if (detailsSubmitted && !chargesEnabled) {
    return (
      <div className="mx-auto max-w-[560px] rounded-lg border border-line bg-surface p-6 shadow-soft">
        <span className="inline-flex items-center rounded-full bg-butter px-3 py-0.5 text-[11.5px] font-semibold text-butter-d">
          <Clock className="mr-1.5 size-3.5" aria-hidden="true" />
          Under review
        </span>
        <h1 className="mt-3 font-serif text-[1.4rem] font-semibold text-ink">
          Stripe is reviewing your account
        </h1>
        <p className="mt-2 text-[13.5px] text-ink-2">
          Your details have been submitted. Stripe typically completes verification within 1–2
          business days. You&apos;ll receive an email when your account is approved.
        </p>
        <Link
          href="/vendor"
          className="mt-5 inline-flex items-center gap-2 rounded-full border border-line-2 bg-surface-2 px-5 py-2.5 text-[13.5px] font-medium text-ink hover:border-leaf-500"
        >
          Back to dashboard
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[560px] rounded-lg border border-gold-300 bg-gold-50 p-6 shadow-soft">
      <span className="inline-flex items-center rounded-full bg-blush px-3 py-0.5 text-[11.5px] font-semibold text-blush-d">
        <AlertTriangle className="mr-1.5 size-3.5" aria-hidden="true" />
        Incomplete
      </span>
      <h1 className="mt-3 font-serif text-[1.4rem] font-semibold text-ink">
        Setup not completed
      </h1>
      <p className="mt-2 text-[13.5px] text-ink-2">
        It looks like your Stripe account setup wasn&apos;t finished. Continue to provide the
        required information.
      </p>
      <Link
        href="/vendor/connect"
        className="mt-5 inline-flex items-center gap-2 rounded-full bg-linear-to-b from-grad-gold-1 to-grad-gold-2 px-5 py-2.5 text-[13.5px] font-semibold text-gold-ink shadow-gold"
      >
        Continue setup
      </Link>
    </div>
  );
}

export default function VendorConnectReturnPage() {
  return (
    <div className="flex min-h-[50vh] items-center justify-center px-4">
      <Suspense
        fallback={
          <div className="h-48 w-full max-w-[560px] animate-pulse rounded-lg bg-surface" />
        }
      >
        <ReturnContent />
      </Suspense>
    </div>
  );
}
