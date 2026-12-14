"use client";

import * as React from "react";
import {
  Area,
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { AdminDashboardChartsData } from "@servyn/domain-admin";
import {
  hasAdminPermission,
  hasAnyAdminPermission,
  type AdminPermission,
  type AdminRole,
} from "@servyn/shared";

interface Props {
  data: AdminDashboardChartsData;
  adminRoles?: AdminRole[];
}

function formatPoundsShort(minor: number): string {
  const pounds = minor / 100;
  if (pounds >= 1000) return `£${(pounds / 1000).toFixed(1)}k`;
  return `£${pounds.toFixed(0)}`;
}

function ChartCard({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle: string;
  children: React.ReactNode;
}) {
  return (
    <div className="rounded-lg border border-line bg-surface p-5 shadow-soft">
      <div className="mb-4">
        <h3 className="font-serif text-[1.05rem] font-semibold text-ink">{title}</h3>
        <p className="text-[12.5px] text-mut">{subtitle}</p>
      </div>
      <div className="h-[220px] w-full">{children}</div>
    </div>
  );
}

const TOOLTIP_STYLE: React.CSSProperties = {
  backgroundColor: "var(--sv-surface)",
  borderColor: "var(--sv-line)",
  borderRadius: "12px",
  fontSize: "12px",
  color: "var(--sv-ink)",
};

export function AdminDashboardCharts({ data, adminRoles = [] }: Props) {
  const queuePermMap: Record<string, AdminPermission> = {
    Disputes: "admin.disputes.resolve",
    Support: "admin.support.read",
    Verification: "admin.verifications.review",
    Safety: "admin.safety.manage",
    Reviews: "admin.reviews.moderate",
  };
  const scopedQueueBacklog = data.queueBacklog.filter((q) => {
    const perm = queuePermMap[q.queue];
    return perm ? hasAdminPermission(adminRoles, perm) : false;
  });

  const canSeeActivity = hasAnyAdminPermission(adminRoles, [
    "admin.analytics.read",
    "admin.bookings.read",
    "admin.orders.read",
  ]);
  const canSeeQueues = scopedQueueBacklog.length > 0;
  const canSeePayments = hasAnyAdminPermission(adminRoles, [
    "admin.payments.read",
    "admin.analytics.read",
  ]);
  const canSeeFunnel = hasAnyAdminPermission(adminRoles, [
    "admin.vendors.read",
    "admin.recruitment.manage",
    "admin.analytics.read",
  ]);

  if (!canSeeActivity && !canSeeQueues && !canSeePayments && !canSeeFunnel) {
    return null;
  }

  const trendChartData = data.dailyTrend.map((d) => ({
    ...d,
    shortDate: d.date.slice(5),
    gmvPounds: Math.round(d.gmvMinor / 100),
  }));

  const paymentChartData = data.paymentFlow.map((p) => ({
    label: p.label,
    held: Math.round(p.heldMinor / 100),
    released: Math.round(p.releasedMinor / 100),
    refunded: Math.round(p.refundedMinor / 100),
  }));

  return (
    <section aria-label="Platform analytics charts" className="mt-8">
      <div className="mb-4">
        <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-gold-600">
          Operational telemetry
        </p>
        <h2 className="mt-0.5 font-serif text-[1.3rem] font-semibold text-ink">
          Last 30 days at a glance
        </h2>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        {canSeeActivity && (
          <ChartCard
            title="Bookings, orders & GMV"
            subtitle="Daily completed & active volume (GBP) and transaction counts"
          >
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={trendChartData} margin={{ top: 6, right: 4, left: -16, bottom: 0 }}>
                <CartesianGrid stroke="var(--sv-line)" strokeDasharray="3 3" vertical={false} />
                <XAxis
                  dataKey="shortDate"
                  tick={{ fill: "var(--sv-mut)", fontSize: 11 }}
                  tickLine={false}
                  axisLine={{ stroke: "var(--sv-line)" }}
                  minTickGap={24}
                />
                <YAxis
                  yAxisId="gmv"
                  tick={{ fill: "var(--sv-mut)", fontSize: 11 }}
                  tickLine={false}
                  axisLine={false}
                  tickFormatter={(v: number) => `£${v}`}
                />
                <YAxis
                  yAxisId="count"
                  orientation="right"
                  allowDecimals={false}
                  tick={{ fill: "var(--sv-mut)", fontSize: 11 }}
                  tickLine={false}
                  axisLine={false}
                />
                <Tooltip contentStyle={TOOLTIP_STYLE} />
                <Area
                  yAxisId="gmv"
                  type="monotone"
                  dataKey="gmvPounds"
                  name="GMV (£)"
                  stroke="var(--sv-leaf-700)"
                  fill="var(--sv-leaf-100)"
                  strokeWidth={2}
                />
                <Line
                  yAxisId="count"
                  type="monotone"
                  dataKey="bookings"
                  name="Bookings"
                  stroke="var(--sv-gold-500)"
                  strokeWidth={2}
                  dot={false}
                />
                <Line
                  yAxisId="count"
                  type="monotone"
                  dataKey="orders"
                  name="Orders"
                  stroke="var(--sv-sky-d)"
                  strokeWidth={2}
                  dot={false}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </ChartCard>
        )}

        {canSeeQueues && (
          <ChartCard
            title="Queue backlog & SLA breaches"
            subtitle="Open items vs. items exceeding target SLA"
          >
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={scopedQueueBacklog} margin={{ top: 6, right: 8, left: -16, bottom: 0 }}>
                <CartesianGrid stroke="var(--sv-line)" strokeDasharray="3 3" vertical={false} />
                <XAxis
                  dataKey="queue"
                  tick={{ fill: "var(--sv-mut)", fontSize: 11 }}
                  tickLine={false}
                  axisLine={{ stroke: "var(--sv-line)" }}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fill: "var(--sv-mut)", fontSize: 11 }}
                  tickLine={false}
                  axisLine={false}
                />
                <Tooltip contentStyle={TOOLTIP_STYLE} />
                <Bar dataKey="open" name="Open" fill="var(--sv-leaf-600)" radius={[4, 4, 0, 0]} />
                <Bar
                  dataKey="slaBreached"
                  name="SLA breached"
                  fill="var(--sv-blush-d)"
                  radius={[4, 4, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </ChartCard>
        )}

        {canSeePayments && (
          <ChartCard
            title="Protected payment flow"
            subtitle="Weekly held, released, and refunded totals (GBP)"
          >
            {paymentChartData.length === 0 ? (
              <div className="flex h-full items-center justify-center text-[13px] text-mut">
                No payment activity in the last 30 days.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={paymentChartData} margin={{ top: 6, right: 8, left: -16, bottom: 0 }}>
                  <CartesianGrid stroke="var(--sv-line)" strokeDasharray="3 3" vertical={false} />
                  <XAxis
                    dataKey="label"
                    tick={{ fill: "var(--sv-mut)", fontSize: 11 }}
                    tickLine={false}
                    axisLine={{ stroke: "var(--sv-line)" }}
                  />
                  <YAxis
                    tick={{ fill: "var(--sv-mut)", fontSize: 11 }}
                    tickLine={false}
                    axisLine={false}
                    tickFormatter={(v: number) => formatPoundsShort(v * 100)}
                  />
                  <Tooltip contentStyle={TOOLTIP_STYLE} />
                  <Bar dataKey="held" name="Held (£)" fill="var(--sv-gold-500)" radius={[4, 4, 0, 0]} />
                  <Bar
                    dataKey="released"
                    name="Released (£)"
                    fill="var(--sv-leaf-700)"
                    radius={[4, 4, 0, 0]}
                  />
                  <Bar
                    dataKey="refunded"
                    name="Refunded (£)"
                    fill="var(--sv-blush-d)"
                    radius={[4, 4, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            )}
          </ChartCard>
        )}

        {canSeeFunnel && (
          <ChartCard
            title="Vendor & seller onboarding funnel"
            subtitle="Invited through to active published listings"
          >
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={data.onboardingFunnel}
                layout="vertical"
                margin={{ top: 6, right: 16, left: 10, bottom: 0 }}
              >
                <CartesianGrid stroke="var(--sv-line)" strokeDasharray="3 3" horizontal={false} />
                <XAxis
                  type="number"
                  allowDecimals={false}
                  tick={{ fill: "var(--sv-mut)", fontSize: 11 }}
                  tickLine={false}
                  axisLine={{ stroke: "var(--sv-line)" }}
                />
                <YAxis
                  type="category"
                  dataKey="stage"
                  tick={{ fill: "var(--sv-ink-2)", fontSize: 12 }}
                  tickLine={false}
                  axisLine={false}
                  width={72}
                />
                <Tooltip contentStyle={TOOLTIP_STYLE} />
                <Bar dataKey="count" name="Accounts" fill="var(--sv-leaf-700)" radius={[0, 6, 6, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </ChartCard>
        )}
      </div>
    </section>
  );
}
