import "server-only";
import type { Metadata } from "next";
import { hasAdminPermission } from "@servyn/shared";
import { requireAnyAdminPermission } from "@/lib/auth";
import { AdminForbiddenCard } from "@/components/admin/AdminForbiddenCard";
import { getDb, feeWaivers, vendorProfiles, or, isNull, gte, eq, type PolicyVersionRow } from "@servyn/db";
import { createAdminRepository } from "@servyn/domain-admin";
import { AdminFeeConfigForm } from "@/components/admin/policy/AdminFeeConfigForm";
import { AdminFeeWaiversClient } from "@/components/admin/policy/AdminFeeWaiversClient";
import { AdminPolicyVersionsClient } from "@/components/admin/policy/AdminPolicyVersionsClient";
import type { FeeWaiverRow } from "@/components/admin/policy/AdminFeeWaiversClient";

export const metadata: Metadata = {
  title: "Policy & fees — Admin",
  robots: { index: false, follow: false },
};

export default async function AdminPolicyPage() {
  const gate = await requireAnyAdminPermission([
    "admin.policy.manage",
    "admin.fee_config.manage",
    "admin.fee_waivers.manage",
  ]);
  if (!gate.allowed) return <AdminForbiddenCard />;
  const adminRoles = gate.session.identity.user.adminRoles;
  const canManageFeeConfig = hasAdminPermission(adminRoles, "admin.fee_config.manage");
  const canManagePolicy = hasAdminPermission(adminRoles, "admin.policy.manage");
  const canManageWaivers = hasAdminPermission(adminRoles, "admin.fee_waivers.manage");

  const db = getDb();
  const repo = createAdminRepository(db);
  type WaiverJoinRow = {
    id: string;
    kind: string;
    vendorId: string | null;
    vendorName: string | null;
    startsOn: Date;
    endsOn: Date | null;
    feeOverrideBps: number;
    promoCode: string | null;
  };

  const [feeConfig, policyVersionsRaw, rawWaiverRows] = await Promise.all([
    repo.getFeeConfig(),
    repo.findPolicyVersions(10),
    db
      .select({
        id: feeWaivers.id,
        kind: feeWaivers.kind,
        vendorId: feeWaivers.vendorId,
        vendorName: vendorProfiles.businessName,
        startsOn: feeWaivers.startsOn,
        endsOn: feeWaivers.endsOn,
        feeOverrideBps: feeWaivers.feeOverrideBps,
        promoCode: feeWaivers.promoCode,
      })
      .from(feeWaivers)
      .leftJoin(vendorProfiles, eq(feeWaivers.vendorId, vendorProfiles.id))
      .where(or(isNull(feeWaivers.endsOn), gte(feeWaivers.endsOn, new Date())))
      .limit(50)
      .catch(() => [] as WaiverJoinRow[]),
  ]);

  const waivers: FeeWaiverRow[] = rawWaiverRows.map((w: WaiverJoinRow) => ({
    id: w.id,
    kind: w.kind,
    vendorId: w.vendorId ?? null,
    vendorName: w.vendorName ?? null,
    startsOn: w.startsOn instanceof Date ? w.startsOn.toISOString() : String(w.startsOn),
    endsOn: w.endsOn ? (w.endsOn instanceof Date ? w.endsOn.toISOString() : String(w.endsOn)) : null,
    feeOverridePctBps: w.feeOverrideBps,
    promoCode: w.promoCode ?? null,
  }));

  const policyVersions = policyVersionsRaw.map((v: PolicyVersionRow) => ({
    id: v.id,
    version: v.version,
    effectiveFrom:
      v.effectiveFrom instanceof Date ? v.effectiveFrom.toISOString() : String(v.effectiveFrom),
    createdAt:
      v.createdAt instanceof Date ? v.createdAt.toISOString() : String(v.createdAt),
    requireReacceptance: v.requireReacceptance ?? false,
    cancellationRules: v.cancellationRules as unknown,
    refundRules: v.refundRules as unknown,
  }));

  return (
    <div>
      <div className="mb-7">
        <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-gold-600">
          Admin console
        </p>
        <h1 className="mt-1 font-serif text-[clamp(1.5rem,2.5vw,2rem)] font-semibold text-ink">
          Policy &amp; fees
        </h1>
        <p className="mt-1 text-[13.5px] text-mut">
          Manage platform fee configuration, cancellation policy versions, and fee waivers.
        </p>
      </div>

      <div className="space-y-10">
        {canManageFeeConfig && (
          <section>
            <h2 className="mb-4 font-serif text-[1.1rem] font-semibold text-ink">
              Fee configuration
            </h2>
            <AdminFeeConfigForm feeConfig={feeConfig} />
          </section>
        )}

        {canManagePolicy && (
          <section>
            <h2 className="mb-4 font-serif text-[1.1rem] font-semibold text-ink">
              Policy versions
            </h2>
            <AdminPolicyVersionsClient versions={policyVersions} />
          </section>
        )}

        {canManageWaivers && (
          <section id="fee-waivers">
            <h2 className="mb-4 font-serif text-[1.1rem] font-semibold text-ink">
              Fee waivers
            </h2>
            <AdminFeeWaiversClient waivers={waivers} />
          </section>
        )}
      </div>
    </div>
  );
}
