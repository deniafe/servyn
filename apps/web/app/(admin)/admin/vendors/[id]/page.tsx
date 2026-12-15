import "server-only";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { requireAdminPermission } from "@/lib/auth";
import { AdminForbiddenCard } from "@/components/admin/AdminForbiddenCard";
import { getDb, auditLog, and, desc, eq } from "@servyn/db";
import { createAdminRepository } from "@servyn/domain-admin";
import { createIdentityRepository } from "@servyn/domain-identity";
import { asVendorId } from "@servyn/core";
import { AdminSuspendVendorDialog } from "@/components/admin/vendors/AdminSuspendVendorDialog";
import { AdminAuditTrailSheet } from "@/components/admin/vendors/AdminAuditTrailSheet";
import { AdminVendorQuickActions } from "@/components/admin/vendors/AdminVendorQuickActions";
import { AdminDocumentViewerSheet } from "@/components/admin/verification/AdminDocumentViewerSheet";

export const metadata: Metadata = {
  title: "Vendor detail — Admin",
  robots: { index: false, follow: false },
};

const GBP = new Intl.NumberFormat("en-GB", { style: "currency", currency: "GBP" });
const VERIFY_PILL: Record<string, string> = {
  verified: "bg-mint text-mint-d",
  pending: "bg-butter text-butter-d",
  rejected: "bg-blush text-blush-d",
  unverified: "bg-surface-2 text-mut",
  suspended: "bg-blush text-blush-d",
};
const STATE_PILL: Record<string, string> = {
  pending: "bg-butter text-butter-d",
  verified: "bg-mint text-mint-d",
  rejected: "bg-blush text-blush-d",
  expired: "bg-blush text-blush-d",
  unverified: "bg-surface-2 text-mut",
};

interface Props {
  params: Promise<{ id: string }>;
}

export default async function AdminVendorDetailPage({ params }: Props) {
  const gate = await requireAdminPermission("admin.vendors.read");
  if (!gate.allowed) return <AdminForbiddenCard />;

  const { id } = await params;
  const db = getDb();
  const adminRepo = createAdminRepository(db);
  const identityRepo = createIdentityRepository(db);

  const [vendor, verifications, vendorAuditEntries] = await Promise.all([
    adminRepo.findVendorDetailForAdmin(id),
    identityRepo.findVerificationsByVendorId
      ? identityRepo.findVerificationsByVendorId(asVendorId(id))
      : Promise.resolve([]),
    db
      .select({
        id: auditLog.id,
        actorId: auditLog.actorId,
        action: auditLog.action,
        metadata: auditLog.metadata,
        at: auditLog.at,
      })
      .from(auditLog)
      .where(and(eq(auditLog.resourceType, "vendor"), eq(auditLog.resourceId, id)))
      .orderBy(desc(auditLog.at))
      .limit(25),
  ]);

  if (!vendor) notFound();

  return (
    <div className="max-w-[900px]">
      <div className="mb-6">
        <Link href="/admin/vendors" className="text-[13px] text-leaf-600 hover:underline">
          ← Vendors &amp; sellers
        </Link>
        <h1 className="mt-1 font-serif text-[clamp(1.5rem,2.5vw,2rem)] font-semibold text-ink">
          {vendor.businessName}
        </h1>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <span
            className={`rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold capitalize ${VERIFY_PILL[vendor.verificationStatus] ?? "bg-surface-2 text-mut"}`}
          >
            {vendor.verificationStatus}
          </span>
          {vendor.isSuspended && (
            <span className="rounded-full bg-blush px-2.5 py-0.5 text-[11.5px] font-semibold text-blush-d">
              Suspended
            </span>
          )}
          {vendor.isSeller && (
            <span className="rounded-full bg-sky px-2.5 py-0.5 text-[11.5px] font-semibold text-sky-d">
              Seller
            </span>
          )}
        </div>
      </div>

      {/* Profile card */}
      <div className="mb-5 rounded-lg border border-line bg-surface p-5 shadow-soft">
        <h2 className="mb-4 text-[12px] font-bold uppercase tracking-[0.1em] text-mut">
          Profile
        </h2>
        <dl className="grid gap-3 text-[13.5px] sm:grid-cols-2">
          <div>
            <dt className="text-[11.5px] font-semibold uppercase tracking-[0.08em] text-mut">
              Owner email
            </dt>
            <dd className="mt-0.5 text-ink">{vendor.ownerEmail}</dd>
          </div>
          <div>
            <dt className="text-[11.5px] font-semibold uppercase tracking-[0.08em] text-mut">
              Slug
            </dt>
            <dd className="mt-0.5 text-ink-2">{vendor.slug}</dd>
          </div>
          <div>
            <dt className="text-[11.5px] font-semibold uppercase tracking-[0.08em] text-mut">
              Stripe account
            </dt>
            <dd className="mt-0.5 text-ink-2">
              {vendor.stripeAccountId ?? <span className="text-mut italic">Not connected</span>}
            </dd>
          </div>
          <div>
            <dt className="text-[11.5px] font-semibold uppercase tracking-[0.08em] text-mut">
              Joined
            </dt>
            <dd className="mt-0.5 text-ink-2">
              {vendor.joinedAt instanceof Date
                ? vendor.joinedAt.toLocaleDateString("en-GB")
                : new Date(vendor.joinedAt).toLocaleDateString("en-GB")}
            </dd>
          </div>
          <div>
            <dt className="text-[11.5px] font-semibold uppercase tracking-[0.08em] text-mut">
              Total bookings
            </dt>
            <dd className="mt-0.5 font-serif text-[1.4rem] font-semibold text-ink">
              {vendor.bookingCount}
            </dd>
          </div>
          <div>
            <dt className="text-[11.5px] font-semibold uppercase tracking-[0.08em] text-mut">
              Total earnings
            </dt>
            <dd className="mt-0.5 font-serif text-[1.4rem] font-semibold text-leaf-800">
              {GBP.format(vendor.earningsMinor / 100)}
            </dd>
          </div>
          {vendor.description && (
            <div className="sm:col-span-2">
              <dt className="text-[11.5px] font-semibold uppercase tracking-[0.08em] text-mut">
                Description
              </dt>
              <dd className="mt-0.5 text-ink-2">{vendor.description}</dd>
            </div>
          )}
        </dl>
      </div>

      {/* Actions */}
      <div className="mb-5 flex flex-wrap gap-2">
        <AdminVendorQuickActions
          vendorId={id}
          businessName={vendor.businessName}
          verificationStatus={vendor.verificationStatus}
        />
        <AdminSuspendVendorDialog
          vendorId={id}
          businessName={vendor.businessName}
          isSuspended={vendor.isSuspended}
        />
        <AdminAuditTrailSheet
          businessName={vendor.businessName}
          entries={vendorAuditEntries}
        />
        <Link
          href={`/admin/audit?resourceType=vendor&resourceId=${id}`}
          className="rounded-full border border-line-2 bg-surface-2 px-4 py-2 text-[13px] font-medium text-ink-2 hover:bg-surface hover:text-ink"
        >
          Full audit log
        </Link>
        <Link
          href={`/admin/verification`}
          className="rounded-full border border-line-2 bg-surface-2 px-4 py-2 text-[13px] font-medium text-ink-2 hover:bg-surface hover:text-ink"
        >
          View verifications
        </Link>
      </div>

      {/* Services table */}
      <div className="mb-5 rounded-lg border border-line bg-surface shadow-soft">
        <div className="flex items-center justify-between border-b border-line px-5 py-3">
          <h2 className="text-[13px] font-semibold text-ink">
            Services ({vendor.services.length})
          </h2>
          <Link
            href={`/services/${vendor.slug}`}
            className="text-[12.5px] font-medium text-leaf-700 hover:underline"
          >
            View public profile →
          </Link>
        </div>
        {vendor.services.length === 0 ? (
          <p className="px-5 py-4 text-[13px] text-mut">No services created yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-[13px]">
              <thead>
                <tr className="bg-leaf-900">
                  {["Service", "Category", "Price", "Booking model", "Status"].map((h) => (
                    <th
                      key={h}
                      className="px-4 py-2.5 text-left text-[11px] font-bold uppercase tracking-[0.08em] text-gold-300"
                    >
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {vendor.services.map((svc, i) => (
                  <tr
                    key={svc.id}
                    className={`border-b border-line last:border-0 ${i % 2 === 1 ? "bg-surface-2" : "bg-surface"}`}
                  >
                    <td className="px-4 py-2.5 font-medium text-ink">
                      <Link
                        href={`/services/${vendor.slug}`}
                        className="hover:text-leaf-700 hover:underline"
                      >
                        {svc.title}
                      </Link>
                    </td>
                    <td className="px-4 py-2.5 text-ink-2">
                      {svc.categoryName ?? <span className="italic text-mut">—</span>}
                    </td>
                    <td className="px-4 py-2.5 tabular-nums text-ink">
                      {GBP.format(svc.priceMinor / 100)}
                    </td>
                    <td className="px-4 py-2.5 capitalize text-ink-2">
                      {svc.bookingModel.replace(/_/g, " ")}
                    </td>
                    <td className="px-4 py-2.5">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold capitalize ${
                          svc.listingStatus === "active"
                            ? "bg-mint text-mint-d"
                            : svc.listingStatus === "flagged"
                              ? "bg-blush text-blush-d"
                              : "bg-surface-2 text-mut"
                        }`}
                      >
                        {svc.listingStatus}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Verifications table */}
      {verifications.length > 0 && (
        <div className="rounded-lg border border-line bg-surface shadow-soft">
          <div className="border-b border-line px-5 py-3">
            <h2 className="text-[13px] font-semibold text-ink">Verification documents</h2>
          </div>
          <table className="w-full text-[13px]">
            <thead>
              <tr className="bg-leaf-900">
                {["Kind", "State", "Expires", "Submitted", "Document"].map((h) => (
                  <th
                    key={h}
                    className="px-4 py-2.5 text-left text-[11px] font-bold uppercase tracking-[0.08em] text-gold-300"
                  >
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {verifications.map((v, i) => (
                <tr
                  key={v.id as string}
                  className={`border-b border-line last:border-0 ${i % 2 === 1 ? "bg-surface-2" : "bg-surface"}`}
                >
                  <td className="px-4 py-2.5 capitalize text-ink-2">
                    {v.kind.replace(/_/g, " ")}
                  </td>
                  <td className="px-4 py-2.5">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold capitalize ${STATE_PILL[v.state] ?? "bg-surface-2 text-mut"}`}
                    >
                      {v.state}
                    </span>
                  </td>
                  <td className="px-4 py-2.5 text-mut">
                    {v.expiresOn
                      ? v.expiresOn.toLocaleDateString("en-GB")
                      : <span className="italic">—</span>}
                  </td>
                  <td className="px-4 py-2.5 text-mut">
                    {v.createdAt.toLocaleDateString("en-GB")}
                  </td>
                  <td className="px-4 py-2.5">
                    {v.objectKey ? (
                      <AdminDocumentViewerSheet
                        verificationId={v.id as string}
                        kind={v.kind}
                        objectKey={v.objectKey}
                      />
                    ) : (
                      <span className="text-mut">—</span>
                    )}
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
