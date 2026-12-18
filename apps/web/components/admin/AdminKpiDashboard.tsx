"use client";

import Link from "next/link";
import { AlertTriangle, CreditCard, Inbox, Scale, ShieldCheck, Star } from "lucide-react";
import type { AdminDashboardChartsData } from "@servyn/domain-admin";
import {
  ADMIN_ROLE_META,
  hasAdminPermission,
  hasAnyAdminPermission,
  type AdminPermission,
  type AdminRole,
} from "@servyn/shared";
import { AdminAiHealthBriefing } from "@/components/admin/AdminAiHealthBriefing";
import { AdminDashboardCharts } from "@/components/admin/AdminDashboardCharts";

interface KpiCounts {
  openDisputes: number;
  oldestOpenDisputeHours?: number | null;
  pendingVerifications: number;
  openSafeguarding: number;
  pendingReviews: number;
  openSupportTickets: number;
  paymentsHeldMinor: number;
  paymentsReleasedTodayMinor?: number;
}

interface Props {
  counts: KpiCounts;
  chartsData?: AdminDashboardChartsData;
  adminRoles?: AdminRole[];
}

function formatPounds(minor: number) {
  return new Intl.NumberFormat("en-GB", { style: "currency", currency: "GBP" }).format(minor / 100);
}

function KpiTile({
  label,
  value,
  subtext,
  href,
  icon: Icon,
  urgent,
}: {
  label: string;
  value: string | number;
  subtext?: string;
  href: string;
  icon: React.ElementType;
  urgent?: boolean;
}) {
  return (
    <Link
      href={href}
      className={`group flex flex-col gap-3 rounded-lg border bg-surface p-5 shadow-soft transition-all hover:border-line-2 hover:shadow-lift ${
        urgent && Number(value) > 0 ? "border-blush/60" : "border-line"
      }`}
    >
      <div className="flex items-center justify-between">
        <span className="text-[12px] font-semibold uppercase tracking-[0.1em] text-mut">
          {label}
        </span>
        <span
          className={`inline-flex size-8 items-center justify-center rounded-full ${
            urgent && Number(value) > 0 ? "bg-blush text-blush-d" : "bg-leaf-50 text-leaf-700"
          }`}
        >
          <Icon className="size-4" aria-hidden />
        </span>
      </div>
      <div>
        <p className="font-serif text-[2rem] font-semibold leading-none text-ink tabular-nums">
          {value}
        </p>
        {subtext && <p className="mt-1 text-[12px] text-mut">{subtext}</p>}
      </div>
      <span className="text-[12px] font-medium text-leaf-600 opacity-0 transition-opacity group-hover:opacity-100">
        View →
      </span>
    </Link>
  );
}

export function AdminKpiDashboard({ counts, chartsData, adminRoles = [] }: Props) {
  const tiles = [
    {
      permission: "admin.disputes.resolve" as AdminPermission,
      label: "Open disputes",
      value: counts.openDisputes,
      subtext:
        counts.oldestOpenDisputeHours !== null && counts.oldestOpenDisputeHours !== undefined
          ? `Oldest open: ${counts.oldestOpenDisputeHours}h`
          : "Requires admin resolution",
      href: "/admin/disputes",
      icon: Scale,
      urgent: true,
    },
    {
      permission: "admin.verifications.review" as AdminPermission,
      label: "Pending verifications",
      value: counts.pendingVerifications,
      subtext: "Documents awaiting review",
      href: "/admin/verification",
      icon: ShieldCheck,
      urgent: true,
    },
    {
      permission: "admin.safety.manage" as AdminPermission,
      label: "Open safety reports",
      value: counts.openSafeguarding,
      subtext: "Childcare & safeguarding",
      href: "/admin/safety",
      icon: AlertTriangle,
      urgent: true,
    },
    {
      permission: "admin.reviews.moderate" as AdminPermission,
      label: "Pending reviews",
      value: counts.pendingReviews,
      subtext: "Awaiting moderation",
      href: "/admin/reviews",
      icon: Star,
      urgent: false,
    },
    {
      permission: "admin.support.read" as AdminPermission,
      label: "Open support tickets",
      value: counts.openSupportTickets,
      subtext: "Across all queues",
      href: "/admin/support",
      icon: Inbox,
      urgent: true,
    },
    {
      permission: "admin.payments.read" as AdminPermission,
      label: "Payments held",
      value: formatPounds(counts.paymentsHeldMinor),
      subtext:
        counts.paymentsReleasedTodayMinor !== undefined
          ? `Released today: ${formatPounds(counts.paymentsReleasedTodayMinor)}`
          : "In protected payment hold",
      href: "/admin/payments",
      icon: CreditCard,
      urgent: false,
    },
  ].filter((t) => hasAdminPermission(adminRoles, t.permission));

  const allQuickLinks: Array<{
    label: string;
    href: string;
    permissions: AdminPermission[];
  }> = [
    { label: "All bookings", href: "/admin/bookings", permissions: ["admin.bookings.read"] },
    { label: "All vendors", href: "/admin/vendors", permissions: ["admin.vendors.read"] },
    { label: "All orders", href: "/admin/orders", permissions: ["admin.orders.read"] },
    {
      label: "Policy & fees",
      href: "/admin/policy",
      permissions: ["admin.policy.manage", "admin.fee_config.manage", "admin.fee_waivers.manage"],
    },
    { label: "Recruitment", href: "/admin/recruitment", permissions: ["admin.recruitment.manage"] },
    { label: "Analytics", href: "/admin/analytics", permissions: ["admin.analytics.read"] },
    { label: "Audit log", href: "/admin/audit", permissions: ["admin.audit.read"] },
    { label: "Data rights", href: "/admin/data-rights", permissions: ["admin.data_rights.manage"] },
    { label: "Taxonomy", href: "/admin/taxonomy", permissions: ["admin.taxonomy.manage"] },
  ];
  const quickLinks = allQuickLinks.filter((l) => hasAnyAdminPermission(adminRoles, l.permissions));

  return (
    <div>
      <div className="mb-7">
        <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-gold-600">
          Admin console
        </p>
        <h1 className="mt-1 font-serif text-[clamp(1.6rem,2.5vw,2rem)] font-semibold leading-tight text-ink">
          Dashboard
        </h1>
        <p className="mt-1 text-[13.5px] text-mut">
          Live queue counts and platform health at a glance.
        </p>
        {adminRoles.length > 0 && (
          <div className="mt-3 flex flex-wrap items-center gap-1.5">
            {adminRoles.map((r) => (
              <span
                key={r}
                className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${ADMIN_ROLE_META[r].pillClass}`}
              >
                {ADMIN_ROLE_META[r].label}
              </span>
            ))}
          </div>
        )}
      </div>

      <AdminAiHealthBriefing />

      {tiles.length > 0 && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {tiles.map((t) => (
            <KpiTile
              key={t.href}
              label={t.label}
              value={t.value}
              subtext={t.subtext}
              href={t.href}
              icon={t.icon}
              urgent={t.urgent}
            />
          ))}
        </div>
      )}

      {chartsData && <AdminDashboardCharts data={chartsData} adminRoles={adminRoles} />}

      {quickLinks.length > 0 && (
        <div className="mt-8">
          <h2 className="mb-3 text-[13px] font-semibold uppercase tracking-[0.1em] text-mut">
            Quick access
          </h2>
          <div className="flex flex-wrap gap-2">
            {quickLinks.map((l) => (
              <Link
                key={l.href}
                href={l.href}
                className="rounded-full border border-line-2 bg-surface-2 px-3 py-1.5 text-[12.5px] font-medium text-ink-2 hover:bg-surface hover:text-ink"
              >
                {l.label}
              </Link>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
