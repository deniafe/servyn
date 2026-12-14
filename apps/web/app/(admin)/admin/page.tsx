import { Suspense } from "react";
import type { Metadata } from "next";
import { requireRole } from "@/lib/auth";
import { getDb } from "@servyn/db";
import { createAdminRepository, type AdminDashboardChartsData } from "@servyn/domain-admin";
import { hasAdminPermission, hasAnyAdminPermission, type AdminPermission } from "@servyn/shared";
import { AdminKpiDashboard } from "@/components/admin/AdminKpiDashboard";

export const metadata: Metadata = {
  title: "Dashboard — Servyn Admin",
  robots: { index: false, follow: false },
};

async function AdminDashboardContent() {
  const gate = await requireRole("admin", { returnTo: "/admin" });
  if (!gate.allowed) return null;

  const repo = createAdminRepository(getDb());
  const [counts, chartsData] = await Promise.all([
    repo.getAdminKpiCounts(),
    repo.getAdminDashboardChartsData(30),
  ]);

  const roles = gate.session.identity.user.adminRoles ?? [];
  const queuePermMap: Record<string, AdminPermission> = {
    Disputes: "admin.disputes.resolve",
    Support: "admin.support.read",
    Verification: "admin.verifications.review",
    Safety: "admin.safety.manage",
    Reviews: "admin.reviews.moderate",
  };

  const scopedChartsData: AdminDashboardChartsData = {
    dailyTrend: hasAnyAdminPermission(roles, [
      "admin.analytics.read",
      "admin.bookings.read",
      "admin.orders.read",
    ])
      ? chartsData.dailyTrend
      : [],
    queueBacklog: chartsData.queueBacklog.filter((q) => {
      const perm = queuePermMap[q.queue];
      return perm ? hasAdminPermission(roles, perm) : false;
    }),
    paymentFlow: hasAnyAdminPermission(roles, ["admin.payments.read", "admin.analytics.read"])
      ? chartsData.paymentFlow
      : [],
    onboardingFunnel: hasAnyAdminPermission(roles, [
      "admin.vendors.read",
      "admin.recruitment.manage",
      "admin.analytics.read",
    ])
      ? chartsData.onboardingFunnel
      : [],
  };

  return (
    <AdminKpiDashboard
      counts={counts}
      chartsData={scopedChartsData}
      adminRoles={roles}
    />
  );
}

export default function AdminDashboardPage() {
  return (
    <Suspense fallback={<div className="h-64 animate-pulse rounded-lg bg-surface" />}>
      <AdminDashboardContent />
    </Suspense>
  );
}
