import type { ReactNode } from "react";
import { Suspense } from "react";
import Link from "next/link";
import { ShieldAlert } from "lucide-react";
import { AuthenticatedShellHeader } from "@/components/auth/AuthenticatedShellHeader";
import { DashboardShellSkeleton } from "@/components/auth/DashboardShellSkeleton";
import { AdminShell } from "@/components/admin/AdminShell";
import { ImpersonationBanner } from "@/components/auth/ImpersonationBanner";
import { getCurrentIdentity, requireRole } from "@/lib/auth";
import { getDb } from "@servyn/db";
import { createAdminRepository } from "@servyn/domain-admin";

async function AdminBadgeCounts() {
  try {
    const repo = createAdminRepository(getDb());
    const counts = await repo.getAdminKpiCounts();
    return {
      openDisputes: counts.openDisputes,
      pendingVerifications: counts.pendingVerifications,
      openSafeguarding: counts.openSafeguarding,
      pendingReviews: counts.pendingReviews,
      openSupportTickets: counts.openSupportTickets,
      openUserReports: counts.openUserReports,
    };
  } catch {
    return {};
  }
}

async function AdminGate({ children }: { children: ReactNode }) {
  const current = await getCurrentIdentity();
  if (current?.impersonatedBy) {
    return (
      <div data-shell="admin" className="min-h-screen bg-cream">
        <ImpersonationBanner
          targetEmail={current.impersonatedBy.targetEmail}
          expiresAt={current.impersonatedBy.expiresAt}
        />
        <main className="mx-auto max-w-[540px] px-6 py-16">
          <section className="rounded-lg border border-line bg-surface p-8 text-center shadow-soft">
            <span className="mx-auto inline-flex size-12 items-center justify-center rounded-full bg-butter text-butter-d">
              <ShieldAlert className="size-6" aria-hidden="true" />
            </span>
            <h1 className="mt-4 font-serif text-2xl font-semibold text-ink">
              Impersonation session active
            </h1>
            <p className="mt-2 text-sm text-mut">
              Admin console routes are disabled while impersonating{" "}
              <strong className="text-ink">{current.impersonatedBy.targetEmail}</strong>. End
              impersonation above or return to the customer dashboard.
            </p>
            <Link
              href="/dashboard"
              className="mt-6 inline-flex items-center justify-center rounded-full bg-leaf-800 px-5 py-2.5 text-sm font-semibold text-cream hover:bg-leaf-700"
            >
              Go to customer dashboard
            </Link>
          </section>
        </main>
      </div>
    );
  }

  const gate = await requireRole("admin", { returnTo: "/admin" });

  if (!gate.allowed) {
    return (
      <div data-shell="admin" className="min-h-screen bg-cream">
        <AuthenticatedShellHeader
          roles={gate.session.identity.roles}
          activeRole={gate.session.activeRole}
        />
        <main className="mx-auto max-w-[540px] px-6 py-16">
          <section className="rounded-lg border border-line bg-surface p-8 text-center shadow-soft">
            <span className="mx-auto inline-flex size-12 items-center justify-center rounded-full bg-blush text-blush-d">
              <ShieldAlert className="size-6" aria-hidden="true" />
            </span>
            <h1 className="mt-4 font-serif text-2xl font-semibold text-ink">403 — Forbidden</h1>
            <p className="mt-2 text-sm text-mut">
              You do not have administrator permissions to access this console.
            </p>
            <Link
              href="/dashboard"
              className="mt-6 inline-flex items-center justify-center rounded-full bg-leaf-800 px-5 py-2.5 text-sm font-semibold text-cream hover:bg-leaf-700"
            >
              Return to Dashboard
            </Link>
          </section>
        </main>
      </div>
    );
  }

  const badgeCounts = await AdminBadgeCounts();

  return (
    <div data-shell="admin" className="bg-cream">
      <AdminShell badgeCounts={badgeCounts} adminRoles={gate.session.identity.user.adminRoles}>
        {children}
      </AdminShell>
    </div>
  );
}

export default function AdminLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<DashboardShellSkeleton />}>
      <AdminGate>{children}</AdminGate>
    </Suspense>
  );
}
