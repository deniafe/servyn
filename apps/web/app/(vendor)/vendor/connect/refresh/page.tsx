import { Suspense } from "react";
import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { getDb } from "@servyn/db";
import { getStripeClient } from "@/lib/stripe";
import { createConnectService } from "@/lib/connect-service";
import { resolveSiteUrl } from "@/lib/seo/metadata";

export const metadata: Metadata = {
  title: "Refreshing payment setup — Servyn Vendor",
  robots: { index: false, follow: false },
};

/**
 * Stripe sends the vendor here when their Account Link has expired.
 * Generates a fresh link and redirects outside try/catch so Next.js
 * NEXT_REDIRECT is never swallowed.
 */
async function RefreshContent() {
  const gate = await requireRole("vendor", { returnTo: "/vendor/connect" });
  if (!gate.allowed) {
    return null;
  }

  const vendor = gate.session.identity.vendorProfile;
  if (!vendor?.stripeAccountId) {
    redirect("/vendor/connect");
  }

  const headersList = await headers();
  const host = headersList.get("host");
  const protocol = host?.startsWith("localhost") ? "http" : "https";
  const origin = host ? `${protocol}://${host}` : resolveSiteUrl();

  let freshUrl: string | null = null;
  try {
    const stripe = getStripeClient();
    const connectSvc = createConnectService(stripe, getDb());
    freshUrl = await connectSvc.createAccountLink(
      vendor.stripeAccountId,
      `${origin}/vendor/connect/return`,
      `${origin}/vendor/connect/refresh`,
    );
  } catch {
    freshUrl = null;
  }

  if (freshUrl) {
    redirect(freshUrl);
  }

  return (
    <div className="mx-auto max-w-[560px] rounded-lg border border-line bg-surface p-6 shadow-soft">
      <span className="inline-flex rounded-full bg-blush px-3 py-0.5 text-[11.5px] font-semibold text-blush-d">
        Error
      </span>
      <h1 className="mt-3 font-serif text-[1.4rem] font-semibold text-ink">
        Could not refresh setup link
      </h1>
      <p className="mt-2 text-[13.5px] text-ink-2">
        There was a problem generating a new setup link. Please try again from your dashboard.
      </p>
      <Link
        href="/vendor/connect"
        className="mt-5 inline-flex items-center gap-2 rounded-full bg-linear-to-b from-grad-gold-1 to-grad-gold-2 px-5 py-2.5 text-[13.5px] font-semibold text-gold-ink shadow-gold"
      >
        Retry
      </Link>
    </div>
  );
}

export default function VendorConnectRefreshPage() {
  return (
    <div className="flex min-h-[50vh] items-center justify-center px-4">
      <Suspense
        fallback={
          <div className="h-48 w-full max-w-[560px] animate-pulse rounded-lg bg-surface" />
        }
      >
        <RefreshContent />
      </Suspense>
    </div>
  );
}
