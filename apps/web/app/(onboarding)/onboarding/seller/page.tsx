import { Suspense } from "react";
import Link from "next/link";
import { getDb } from "@servyn/db";
import { createAdminRepository } from "@servyn/domain-admin";
import { createIdentityRepository } from "@servyn/domain-identity";
import { SellerOnboardingWizard } from "@/components/onboarding/SellerOnboardingWizard";
import { requireAuth } from "@/lib/auth";
import { getFeeConfigFromDb } from "@/lib/fee-config";
import { verifyInviteToken } from "@/lib/invite-token";

async function checkInviteToken(inviteToken: string | undefined): Promise<{
  allowed: boolean;
  reason?: string;
}> {
  if (!inviteToken) {
    return {
      allowed: false,
      reason:
        "Seller sign-up is currently invite-only. Please open the invitation link sent to you by Servyn.",
    };
  }
  const secret = process.env["INVITE_TOKEN_SECRET"];
  if (!secret) {
    return {
      allowed: false,
      reason: "Invitation verification is currently unavailable. Please contact support.",
    };
  }
  const verified = await verifyInviteToken(inviteToken, secret);
  if (!verified.ok) {
    return {
      allowed: false,
      reason: "Your seller invitation link is invalid or has expired.",
    };
  }
  const identityRepo = createIdentityRepository(getDb());
  const invitation = await identityRepo.findVendorInvitationByToken(inviteToken);
  if (
    !invitation ||
    invitation.status !== "pending" ||
    invitation.expiresAt.getTime() <= Date.now()
  ) {
    return {
      allowed: false,
      reason: "This seller invitation has already been used, revoked, or expired.",
    };
  }
  return { allowed: true };
}

async function SellerOnboardingContent({ inviteToken }: { inviteToken?: string }) {
  const session = await requireAuth();
  const isAlreadySeller = Boolean(session.identity.vendorProfile?.isSeller);

  if (!isAlreadySeller) {
    const db = getDb();
    const feeConfig = await getFeeConfigFromDb(createAdminRepository(db));
    const mode = feeConfig.sellerOnboardingMode;

    if (mode === "approval_only") {
      return (
        <div className="rounded-md border border-line bg-surface-2 p-5 text-[13.5px]">
          <p className="font-semibold text-ink">Admin approval required</p>
          <p className="mt-1.5 text-mut">
            Seller onboarding currently requires admin approval before opening a storefront.
          </p>
          <div className="mt-4 flex flex-wrap gap-3">
            <Link
              href="/dashboard"
              className="rounded-full bg-leaf-900 px-4 py-2 text-[12.5px] font-semibold text-gold-300 hover:bg-leaf-800"
            >
              Back to dashboard
            </Link>
            <Link
              href="/founding-vendor"
              className="rounded-full border border-line-2 bg-surface px-4 py-2 text-[12.5px] font-semibold text-ink-2 hover:text-ink"
            >
              Learn about founding sellers
            </Link>
          </div>
        </div>
      );
    }

    if (mode === "invite_only") {
      const check = await checkInviteToken(inviteToken);
      if (!check.allowed) {
        return (
          <div className="rounded-md border border-line bg-surface-2 p-5 text-[13.5px]">
            <p className="font-semibold text-ink">Invitation required</p>
            <p className="mt-1.5 text-mut">{check.reason}</p>
            <div className="mt-4 flex flex-wrap gap-3">
              <Link
                href="/dashboard"
                className="rounded-full bg-leaf-900 px-4 py-2 text-[12.5px] font-semibold text-gold-300 hover:bg-leaf-800"
              >
                Back to dashboard
              </Link>
              <Link
                href="/founding-vendor"
                className="rounded-full border border-line-2 bg-surface px-4 py-2 text-[12.5px] font-semibold text-ink-2 hover:text-ink"
              >
                Apply as a founding vendor
              </Link>
            </div>
          </div>
        );
      }
    }
  }

  const existingName =
    session.identity.vendorProfile?.businessName ??
    session.identity.customerProfile?.displayName ??
    "";

  return (
    <SellerOnboardingWizard
      defaultStorefrontName={existingName}
      inviteToken={inviteToken}
    />
  );
}

export default async function SellerOnboardingPage({
  searchParams,
}: {
  searchParams: Promise<{ invite?: string }>;
}) {
  const params = await searchParams;
  const inviteToken = params.invite?.trim() || undefined;

  return (
    <div className="mx-auto max-w-[640px] rounded-lg border border-line bg-surface p-6 shadow-soft sm:p-8">
      <span className="mb-3 inline-flex rounded-full border border-gold-300 bg-gold-100 px-3 py-1 text-[11.5px] font-bold text-butter-d">
        Product Seller Onboarding
      </span>
      <h1 className="font-serif text-2xl font-semibold text-ink sm:text-[28px]">
        Open your African products storefront
      </h1>
      <p className="mt-1.5 text-sm text-mut">
        Sell retail or bulk African products under the same Servyn account.
      </p>
      <div className="mt-6">
        <Suspense fallback={<div className="h-72 rounded-md bg-surface-2" />}>
          <SellerOnboardingContent inviteToken={inviteToken} />
        </Suspense>
      </div>
    </div>
  );
}
