import "server-only";
import Link from "next/link";
import { getDb } from "@servyn/db";
import { createIdentityRepository } from "@servyn/domain-identity";
import { requireAdminPermission } from "@/lib/auth";
import { AdminForbiddenCard } from "@/components/admin/AdminForbiddenCard";
import { AdminVerifyActionDialogs } from "@/components/admin/verification/AdminVerifyActionDialogs";
import type { Metadata } from "next";

export const metadata: Metadata = {
  robots: { index: false, follow: false },
  title: "Verification queue — Admin",
};

const STATE_PILL: Record<string, string> = {
  pending: "bg-butter text-butter-d",
  verified: "bg-mint text-mint-d",
  rejected: "bg-blush text-blush-d",
  expired: "bg-blush text-blush-d",
  unverified: "bg-surface-2 text-mut",
};

export default async function AdminVerificationPage() {
  const gate = await requireAdminPermission("admin.verifications.review");
  if (!gate.allowed) return <AdminForbiddenCard />;

  const db = getDb();
  const repo = createIdentityRepository(db);
  const rows = await repo.findAllVerificationsForAdmin({ state: "pending" });

  return (
    <div>
      <div className="mb-6 flex items-center justify-between">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-gold-600">
            Admin console
          </p>
          <h1 className="mt-1 font-serif text-[clamp(1.5rem,2.5vw,2rem)] font-semibold text-ink">
            Verification queue
          </h1>
          <p className="text-[13px] text-mut">
            Pending document submissions requiring review.
          </p>
        </div>
        <Link href="/admin" className="text-[13px] text-leaf-600 hover:underline">
          ← Admin
        </Link>
      </div>

      {rows.length === 0 ? (
        <div className="rounded-lg border border-dashed border-line bg-surface py-16 text-center shadow-soft">
          <p className="font-serif text-[1.1rem] font-semibold text-ink">
            No pending verifications
          </p>
          <p className="mt-1 text-[13.5px] text-mut">All submissions have been reviewed.</p>
        </div>
      ) : (
        <div className="overflow-hidden rounded-lg border border-line bg-surface shadow-soft">
          <table className="w-full text-[13.5px]">
            <thead>
              <tr className="bg-leaf-900">
                {["Vendor", "Kind", "State", "Submitted", "Actions"].map((h) => (
                  <th
                    key={h}
                    className="px-4 py-3 text-left text-[11px] font-bold uppercase tracking-[0.08em] text-gold-300"
                  >
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, i) => (
                <tr key={row.id} className={`border-b border-line last:border-0 ${i % 2 === 1 ? "bg-surface-2" : "bg-surface"}`}>
                  <td className="px-4 py-3 text-ink">
                    <Link
                      href={`/services/${row.vendorSlug}`}
                      className="font-semibold text-leaf-600 hover:underline"
                    >
                      {row.businessName}
                    </Link>
                  </td>
                  <td className="px-4 py-3 capitalize text-ink-2">
                    {row.kind.replace(/_/g, " ")}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold ${STATE_PILL[row.state] ?? "bg-surface-2 text-mut"}`}
                    >
                      {row.state}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-mut">
                    {row.createdAt.toLocaleDateString("en-GB")}
                  </td>
                  <td className="px-4 py-3">
                    <AdminVerifyActionDialogs
                      verificationId={row.id}
                      kind={row.kind}
                      vendorId={row.vendorId ?? ""}
                      currentState={row.state}
                      objectKey={row.objectKey ?? null}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
