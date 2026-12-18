import "server-only";
import { redirect } from "next/navigation";
import { getDb, services, categories, eq } from "@servyn/db";
import {
  createIdentityRepository,
  computeRolledUpStatus,
  getRequiredKinds,
  getMissingKinds,
  canPublishListing,
  canPublishEnhancedListing,
} from "@servyn/domain-identity";
import { createCatalogRepository, createVendorRepository } from "@servyn/domain-catalog";
import { VerificationPageClient } from "@/components/verification/VerificationPageClient";
import { SafeguardingPolicyCard } from "@/components/verification/SafeguardingPolicyCard";
import { requireRole } from "@/lib/auth";
import type { Metadata } from "next";
import type { VerificationListResponse } from "@servyn/shared";

export const metadata: Metadata = {
  robots: "noindex",
  title: "Verification & Compliance — Servyn",
};

export default async function VendorVerificationPage() {
  const auth = await requireRole("vendor", {});
  if (!auth.allowed) redirect("/vendor");

  const { identity } = auth.session;
  if (!identity.vendorProfile) redirect("/onboarding");

  const db = getDb();
  const repo = createIdentityRepository(db);

  // Detect trust tier from the vendor's category or any of their services.
  let trustTier: "standard" | "enhanced" = "standard";
  try {
    const [catalogVendor, serviceTiers] = await Promise.all([
      createVendorRepository(db).findVendorProfileById(identity.vendorProfile.id as string),
      db
        .select({ tier: categories.trustTier })
        .from(services)
        .innerJoin(categories, eq(services.categoryId, categories.id))
        .where(eq(services.vendorId, identity.vendorProfile.id as string))
        .catch(() => [] as Array<{ tier: string }>),
    ]);
    if (serviceTiers.some((r) => r.tier === "enhanced")) {
      trustTier = "enhanced";
    } else if (catalogVendor?.categoryId) {
      const catalogRepo = createCatalogRepository(db);
      const category = await catalogRepo.findCategoryById(catalogVendor.categoryId);
      if (category?.trustTier === "enhanced") {
        trustTier = "enhanced";
      }
    }
  } catch {
    // Non-critical — degrade to standard tier
  }

  const required = getRequiredKinds(trustTier);
  const verificationList = await repo.findVerificationsByVendorId(identity.vendorProfile.id);
  const missing = getMissingKinds(verificationList, required);
  const rolledUpStatus = computeRolledUpStatus(verificationList, required);
  const publishable =
    trustTier === "enhanced"
      ? canPublishEnhancedListing(identity.vendorProfile, verificationList)
      : canPublishListing(identity.vendorProfile);

  // For enhanced tier, also check safeguarding policy acceptance
  const safeguardingAccepted = !!identity.vendorProfile.safeguardingPolicyAcceptedAt;
  const safeguardingAcceptedAt = identity.vendorProfile.safeguardingPolicyAcceptedAt ?? null;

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
    rolledUpStatus,
    requiredKinds: required,
    missingKinds: missing,
    canPublish: publishable,
  };

  return (
    <div className="px-6 py-10">
      <div className="max-w-[720px] mx-auto">
        <h1 className="mb-1 font-serif text-[1.6rem] font-semibold text-ink">
          Verification &amp; Compliance
        </h1>
        <p className="mb-6 text-[13.5px] text-mut">
          Upload identity and business documents to publish your listings. Servyn verifies your
          ID and business registration. We do not certify suitability.
        </p>
        <VerificationPageClient initialData={initialData} />
        {trustTier === "enhanced" && (
          <div className="mt-6">
            <h2 className="mb-3 font-serif text-[1.1rem] font-semibold text-ink">
              Childcare safeguarding
            </h2>
            <SafeguardingPolicyCard
              accepted={safeguardingAccepted}
              acceptedAt={safeguardingAcceptedAt}
            />
          </div>
        )}
      </div>
    </div>
  );
}
