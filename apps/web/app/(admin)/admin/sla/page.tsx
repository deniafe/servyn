import "server-only";
import type { Metadata } from "next";
import { requireAdminPermission } from "@/lib/auth";
import { AdminForbiddenCard } from "@/components/admin/AdminForbiddenCard";
import { getDb } from "@servyn/db";
import { createAdminRepository } from "@servyn/domain-admin";
import { AdminSlaSettingsForm } from "@/components/admin/sla/AdminSlaSettingsForm";

export const metadata: Metadata = {
  title: "SLA settings — Admin",
  robots: { index: false, follow: false },
};

export default async function AdminSlaPage() {
  const gate = await requireAdminPermission("admin.sla.manage");
  if (!gate.allowed) return <AdminForbiddenCard />;

  const repo = createAdminRepository(getDb());
  const config = await repo.getSlaConfig();

  return (
    <div>
      <div className="mb-7">
        <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-gold-600">
          Admin console
        </p>
        <h1 className="mt-1 font-serif text-[clamp(1.5rem,2.5vw,2rem)] font-semibold text-ink">
          SLA settings
        </h1>
        <p className="mt-1 text-[13.5px] text-mut">
          Configure response time targets and assignee emails per queue.
        </p>
      </div>
      <AdminSlaSettingsForm config={config} />
    </div>
  );
}
