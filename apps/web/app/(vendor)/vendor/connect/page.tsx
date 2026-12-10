import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { ConnectOnboardingClient } from "@/components/vendor/ConnectOnboardingClient";
import type { ConnectStatusDto } from "@servyn/shared";

export const metadata: Metadata = {
  title: "Payment setup — Servyn Vendor",
  robots: { index: false, follow: false },
};

async function ConnectContent() {
  const gate = await requireRole("vendor", { requireMfa: true, returnTo: "/vendor/connect" });
  if (!gate.allowed) return null;

  const { session } = gate;
  const vendor = session.identity.vendorProfile;

  // Pre-fetch connect status server-side from the cached DB columns
  // (avoids a live Stripe call on every page load — webhook + status endpoint keep it fresh)
  const status: ConnectStatusDto = vendor?.stripeAccountId
    ? {
        connected: true,
        chargesEnabled: vendor.connectChargesEnabled ?? false,
        payoutsEnabled: vendor.connectPayoutsEnabled ?? false,
        detailsSubmitted: vendor.connectDetailsSubmitted ?? false,
        requirementsCurrentlyDue: [],
      }
    : { connected: false };

  return (
    <div className="mx-auto max-w-[640px] space-y-6">
      <div>
        <Link
          href="/vendor"
          className="text-[13px] font-medium text-leaf-700 hover:underline"
        >
          ← Back to dashboard
        </Link>
        <div className="mt-3">
          <span className="inline-flex rounded-full border border-gold-300 bg-gold-100 px-3 py-1 text-[11.5px] font-bold text-butter-d">
            Payments
          </span>
        </div>
        <h1 className="mt-2 font-serif text-[clamp(1.5rem,2.5vw,2rem)] font-semibold leading-tight text-ink">
          Stripe Connect setup
        </h1>
        <p className="mt-1.5 text-[14px] text-ink-2">
          Connect your Stripe account to receive protected payments from customers.
        </p>
      </div>

      <ConnectOnboardingClient initialStatus={status} />
    </div>
  );
}

export default function VendorConnectPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-[640px] space-y-4">
          <div className="h-6 w-32 animate-pulse rounded bg-line" />
          <div className="h-48 animate-pulse rounded-lg bg-surface" />
        </div>
      }
    >
      <ConnectContent />
    </Suspense>
  );
}
