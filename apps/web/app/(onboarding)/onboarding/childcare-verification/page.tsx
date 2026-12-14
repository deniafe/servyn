import "server-only";
import { redirect } from "next/navigation";
import { getDb } from "@servyn/db";
import {
  createIdentityRepository,
  computeRolledUpStatus,
  getRequiredKinds,
  getMissingKinds,
  canPublishEnhancedListing,
} from "@servyn/domain-identity";
import { CheckCircle2, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { VerificationPageClient } from "@/components/verification/VerificationPageClient";
import { SafeguardingPolicyCard } from "@/components/verification/SafeguardingPolicyCard";
import { requireAuth } from "@/lib/auth";
import type { Metadata } from "next";
import type { VerificationListResponse } from "@servyn/shared";

export const metadata: Metadata = {
  robots: "noindex",
  title: "Childcare verification — Servyn",
};

export default async function ChildcareVerificationPage() {
  const session = await requireAuth();
  const { identity } = session;

  const db = getDb();
  const repo = createIdentityRepository(db);
  const vendorProfile = identity.vendorProfile;

  if (!vendorProfile) redirect("/onboarding");

  const required = getRequiredKinds("enhanced");
  const verificationList = await repo.findVerificationsByVendorId(vendorProfile.id);
  const missing = getMissingKinds(verificationList, required);
  const status = computeRolledUpStatus(verificationList, required);
  const safeguardingAccepted = !!vendorProfile.safeguardingPolicyAcceptedAt;
  const safeguardingAcceptedAt = vendorProfile.safeguardingPolicyAcceptedAt ?? null;
  const publishable = canPublishEnhancedListing(vendorProfile, verificationList);

  const initialData: VerificationListResponse = {
    verifications: verificationList.map((v) => ({
      id: v.id,
      vendorId: v.vendorId,
      kind: v.kind,
      state: v.state,
      objectKey: v.objectKey,
      expiresOn: v.expiresOn?.toISOString() ?? null,
      metadata: v.metadata ?? undefined,
      createdAt: v.createdAt.toISOString(),
      updatedAt: v.updatedAt.toISOString(),
    })),
    rolledUpStatus: status,
    requiredKinds: required,
    missingKinds: missing,
    canPublish: publishable,
  };

  return (
    <div className="min-h-screen bg-cream px-4 py-12">
      <div className="mx-auto max-w-[720px]">
        <div className="mb-6 flex items-start gap-4">
          <div className="flex size-12 shrink-0 items-center justify-center rounded-full bg-leaf-50">
            <ShieldCheck className="size-6 text-leaf-700" aria-hidden="true" />
          </div>
          <div>
            <h1 className="font-serif text-[1.5rem] font-semibold text-ink">
              Childcare enhanced verification
            </h1>
            <p className="mt-1 text-[13.5px] text-mut">
              Upload all five documents and accept the safeguarding policy before you can publish
              childcare listings. Servyn verifies your ID and current DBS certificate — we do not
              certify suitability.
            </p>
          </div>
        </div>

        {publishable ? (
          <div className="rounded-lg border border-line bg-surface p-8 shadow-soft">
            <div className="mb-6 flex items-center gap-3 rounded-lg border border-leaf-200 bg-leaf-50 p-4">
              <CheckCircle2 className="size-5 shrink-0 text-leaf-600" aria-hidden="true" />
              <p className="text-[13.5px] font-medium text-leaf-700">
                Enhanced verification complete. You can now publish childcare listings.
              </p>
            </div>
            <Link
              href="/vendor"
              className="inline-flex items-center rounded-full bg-linear-to-b from-grad-gold-1 to-grad-gold-2 px-6 py-2.5 text-sm font-semibold text-gold-ink shadow-gold"
            >
              Go to dashboard
            </Link>
          </div>
        ) : (
          <div className="space-y-6">
            <VerificationPageClient initialData={initialData} />

            <div>
              <h2 className="mb-3 font-serif text-[1.1rem] font-semibold text-ink">
                Childcare safeguarding policy
              </h2>
              <SafeguardingPolicyCard
                accepted={safeguardingAccepted}
                acceptedAt={safeguardingAcceptedAt}
              />
            </div>

            <div className="flex justify-end">
              <Link
                href="/vendor"
                className="inline-flex items-center rounded-full border border-line-2 bg-surface-2 px-5 py-2.5 text-[13.5px] font-medium text-ink-2 hover:border-leaf-500"
              >
                Go to dashboard
              </Link>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
