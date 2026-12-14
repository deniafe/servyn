import type { ReactNode } from "react";
import { Suspense } from "react";
import { AuthenticatedShellHeader } from "@/components/auth/AuthenticatedShellHeader";
import { DashboardShellSkeleton } from "@/components/auth/DashboardShellSkeleton";
import { PolicyAcceptanceGate } from "@/components/policy/PolicyAcceptanceGate";
import { requireRole } from "@/lib/auth";
import { getPendingPolicyForSession } from "@/lib/pending-policy";

async function VendorGate({ children }: { children: ReactNode }) {
  const gate = await requireRole("vendor", { returnTo: "/vendor" });
  if (!gate.allowed) return null;

  const pendingPolicy = await getPendingPolicyForSession(gate.session);

  return (
    <div data-shell="vendor" className="min-h-screen bg-cream">
      <AuthenticatedShellHeader
        roles={gate.session.identity.roles}
        activeRole="vendor"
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

export default function VendorLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<DashboardShellSkeleton />}>
      <VendorGate>{children}</VendorGate>
    </Suspense>
  );
}
