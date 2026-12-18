import type { ReactNode } from "react";
import { Suspense } from "react";
import { forbidden, redirect } from "next/navigation";
import { DashboardShellSkeleton } from "@/components/auth/DashboardShellSkeleton";
import { AdminShell } from "@/components/admin/AdminShell";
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
    redirect("/dashboard");
  }

  const gate = await requireRole("admin", { returnTo: "/admin" });

  if (!gate.allowed) {
    forbidden();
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
