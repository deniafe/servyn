import type { ReactNode } from "react";
import { Suspense } from "react";
import { AuthenticatedShellHeader } from "@/components/auth/AuthenticatedShellHeader";
import { PolicyAcceptanceGate } from "@/components/policy/PolicyAcceptanceGate";
import { requireAuth } from "@/lib/auth";
import { getPendingPolicyForSession } from "@/lib/pending-policy";

async function AccountGate({ children }: { children: ReactNode }) {
  const session = await requireAuth();

  const pendingPolicy = await getPendingPolicyForSession(session);

  return (
    <div data-shell="account" className="min-h-screen bg-cream">
      <AuthenticatedShellHeader
        roles={session.identity.roles}
        activeRole={session.activeRole}
        impersonatedBy={session.impersonatedBy}
      />
      {pendingPolicy && (
        <PolicyAcceptanceGate
          policyVersionId={pendingPolicy.id}
          versionLabel={pendingPolicy.version}
          effectiveFrom={pendingPolicy.effectiveFrom}
        />
      )}
      <main className="mx-auto max-w-[1240px] px-6 py-10 max-[720px]:px-4">{children}</main>
    </div>
  );
}

export default function AccountLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<div className="min-h-screen bg-cream" />}>
      <AccountGate>{children}</AccountGate>
    </Suspense>
  );
}
