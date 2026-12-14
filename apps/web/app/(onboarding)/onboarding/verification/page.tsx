import "server-only";
import { redirect } from "next/navigation";
import { getDb } from "@servyn/db";
import {
  createIdentityRepository,
  computeRolledUpStatus,
  getRequiredKinds,
} from "@servyn/domain-identity";
import { CheckCircle2, Clock, XCircle, Upload } from "lucide-react";
import Link from "next/link";
import { requireAuth } from "@/lib/auth";
import type { Metadata } from "next";

export const metadata: Metadata = {
  robots: "noindex",
  title: "Verification status — Servyn",
};

export default async function OnboardingVerificationPage() {
  const session = await requireAuth();
  const { identity } = session;

  const db = getDb();
  const repo = createIdentityRepository(db);
  const vendorProfile = identity.vendorProfile;

  if (!vendorProfile) redirect("/onboarding");

  const verificationList = await repo.findVerificationsByVendorId(vendorProfile.id);
  const required = getRequiredKinds("standard");
  const status = computeRolledUpStatus(verificationList, required);

  return (
    <div className="flex min-h-screen items-center justify-center bg-cream px-4 py-16">
      <div className="w-full max-w-[480px] rounded-lg border border-line bg-surface p-8 shadow-soft">
        {status === "verified" ? (
          <>
            <div className="mb-4 flex size-14 items-center justify-center rounded-full bg-leaf-50">
              <CheckCircle2 className="size-7 text-leaf-600" aria-hidden="true" />
            </div>
            <h1 className="mb-2 font-serif text-[1.5rem] font-semibold text-ink">
              Verification complete
            </h1>
            <p className="mb-6 text-[13.5px] text-ink-2">
              Your documents have been verified. You can now publish your listings.
            </p>
            <Link
              href="/vendor"
              className="inline-flex items-center rounded-full bg-linear-to-b from-grad-gold-1 to-grad-gold-2 px-6 py-2.5 text-sm font-semibold text-gold-ink shadow-gold"
            >
              Go to dashboard
            </Link>
          </>
        ) : status === "pending" ? (
          <>
            <div className="mb-4 flex size-14 items-center justify-center rounded-full bg-gold-50">
              <Clock className="size-7 text-gold-600" aria-hidden="true" />
            </div>
            <h1 className="mb-2 font-serif text-[1.5rem] font-semibold text-ink">
              Documents under review
            </h1>
            <p className="mb-6 text-[13.5px] text-ink-2">
              We&apos;re reviewing your documents. This usually takes 1–2 business days. We&apos;ll
              email you at {identity.user.email} when they&apos;re approved.
            </p>
            <div className="flex gap-3">
              <Link
                href="/vendor"
                className="inline-flex items-center rounded-full bg-leaf-800 px-5 py-2.5 text-sm font-semibold text-cream hover:bg-leaf-700"
              >
                Go to dashboard
              </Link>
              <Link
                href="/vendor/verification"
                className="inline-flex items-center rounded-full border border-line-2 bg-surface-2 px-5 py-2.5 text-sm font-semibold text-ink-2 hover:border-leaf-500"
              >
                View documents
              </Link>
            </div>
          </>
        ) : status === "rejected" ? (
          <>
            <div className="mb-4 flex size-14 items-center justify-center rounded-full bg-blush">
              <XCircle className="size-7 text-blush-d" aria-hidden="true" />
            </div>
            <h1 className="mb-2 font-serif text-[1.5rem] font-semibold text-ink">
              Documents rejected
            </h1>
            <p className="mb-6 text-[13.5px] text-ink-2">
              One or more of your documents couldn&apos;t be verified. Please re-upload the
              required documents from your verification page.
            </p>
            <Link
              href="/vendor/verification"
              className="inline-flex items-center gap-2 rounded-full bg-linear-to-b from-grad-gold-1 to-grad-gold-2 px-6 py-2.5 text-sm font-semibold text-gold-ink shadow-gold"
            >
              <Upload className="size-4" aria-hidden="true" />
              Upload documents
            </Link>
          </>
        ) : (
          /* unverified — default state after first completing the wizard */
          <>
            <div className="mb-4 flex size-14 items-center justify-center rounded-full bg-gold-50">
              <Upload className="size-7 text-gold-600" aria-hidden="true" />
            </div>
            <h1 className="mb-2 font-serif text-[1.5rem] font-semibold text-ink">
              Upload your documents
            </h1>
            <p className="mb-2 text-[13.5px] text-ink-2">
              To publish listings, you need to upload:
            </p>
            <ul className="mb-6 list-disc pl-5 text-[13.5px] text-ink-2 space-y-1">
              <li>Government-issued photo ID (passport or driving licence)</li>
              <li>
                Proof of business (Companies House registration, UTR letter, or VAT certificate)
              </li>
            </ul>
            <p className="mb-6 text-[12px] text-mut">
              Servyn verifies that documents are valid ID and business evidence. Servyn does not
              certify suitability for any service.
            </p>
            <Link
              href="/vendor/verification"
              className="inline-flex items-center gap-2 rounded-full bg-linear-to-b from-grad-gold-1 to-grad-gold-2 px-6 py-2.5 text-sm font-semibold text-gold-ink shadow-gold"
            >
              <Upload className="size-4" aria-hidden="true" />
              Upload documents
            </Link>
          </>
        )}
      </div>
    </div>
  );
}
