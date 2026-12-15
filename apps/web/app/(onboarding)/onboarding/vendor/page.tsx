import { Suspense } from "react";
import { cookies } from "next/headers";
import { getDb } from "@servyn/db";
import { createIdentityRepository } from "@servyn/domain-identity";
import { VendorOnboardingWizard } from "@/components/onboarding/VendorOnboardingWizard";
import { requireAuth } from "@/lib/auth";
import { verifyInviteToken } from "@/lib/invite-token";

async function VendorOnboardingContent({ inviteToken }: { inviteToken?: string }) {
  const session = await requireAuth();
  const cookieStore = await cookies();
  const effectiveInviteToken =
    inviteToken || cookieStore.get("sv_vendor_invite")?.value?.trim() || undefined;

  if (effectiveInviteToken) {
    const secret = process.env["INVITE_TOKEN_SECRET"];
    if (secret) {
      const verified = await verifyInviteToken(effectiveInviteToken, secret).catch(() => ({
        ok: false as const,
      }));
      if (verified.ok) {
        try {
          const repo = createIdentityRepository(getDb());
          const invitation = await repo.findVendorInvitationByToken(effectiveInviteToken);
          if (invitation && invitation.status === "pending") {
            await repo.markVendorInvitationClaimed(invitation.id);
          }
        } catch {
          // Non-fatal: onboarding wizard should still load.
        }
      }
    }
  }

  const existingName =
    session.identity.vendorProfile?.businessName ??
    session.identity.customerProfile?.displayName ??
    "";

  return (
    <VendorOnboardingWizard
      defaultBusinessName={existingName}
      inviteToken={effectiveInviteToken}
    />
  );
}

export default async function VendorOnboardingPage({
  searchParams,
}: {
  searchParams: Promise<{ invite?: string }>;
}) {
  const params = await searchParams;
  const inviteToken = params.invite?.trim() || undefined;

  return (
    <div className="mx-auto max-w-[640px] rounded-lg border border-line bg-surface p-6 shadow-soft sm:p-8">
      <span className="mb-3 inline-flex rounded-full border border-gold-300 bg-gold-100 px-3 py-1 text-[11.5px] font-bold text-butter-d">
        Service Vendor Onboarding
      </span>
      <h1 className="font-serif text-2xl font-semibold text-ink sm:text-[28px]">
        Set up your vendor profile
      </h1>
      <p className="mt-1.5 text-sm text-mut">
        Add service vendor capabilities to your existing Servyn account — no separate login needed.
      </p>
      <div className="mt-6">
        <Suspense fallback={<div className="h-72 rounded-md bg-surface-2" />}>
          <VendorOnboardingContent inviteToken={inviteToken} />
        </Suspense>
      </div>
    </div>
  );
}
