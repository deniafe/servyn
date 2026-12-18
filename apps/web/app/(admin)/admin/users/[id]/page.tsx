import "server-only";
import type { Metadata } from "next";
import { forbidden, notFound } from "next/navigation";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { hasAdminPermission } from "@servyn/shared";
import { requireAdminPermission } from "@/lib/auth";
import { getDb, bookings, payments, exportJobs, eq, sql } from "@servyn/db";
import { createAdminRepository } from "@servyn/domain-admin";
import { AdminSuspendUserDialog } from "@/components/admin/users/AdminSuspendUserDialog";
import { AdminImpersonateDialog } from "@/components/admin/users/AdminImpersonateDialog";
import { AdminDeleteUserDialog } from "@/components/admin/users/AdminDeleteUserDialog";

export const metadata: Metadata = {
  title: "User detail — Admin",
  robots: { index: false, follow: false },
};

interface Props {
  params: Promise<{ id: string }>;
}

const STATUS_PILL: Record<string, string> = {
  active: "bg-mint text-mint-d",
  suspended: "bg-blush text-blush-d",
  pending: "bg-butter text-butter-d",
  deleted: "bg-blush text-blush-d",
};

export default async function AdminUserDetailPage({ params }: Props) {
  const gate = await requireAdminPermission("admin.users.read");
  if (!gate.allowed) forbidden();
  const adminRoles = gate.session.identity.user.adminRoles;
  const canModerate = hasAdminPermission(adminRoles, "admin.users.moderate");
  const canDelete = hasAdminPermission(adminRoles, "admin.users.delete");
  const canImpersonate = hasAdminPermission(adminRoles, "admin.users.impersonate");

  const { id } = await params;
  const db = getDb();
  const repo = createAdminRepository(db);
  const user = await repo.findUserDetailForAdmin(id);
  if (!user) notFound();

  const [bookingCountRow, vendorEarningsRow, gdprJobs] = await Promise.all([
    db
      .select({ count: sql<number>`count(*)::int` })
      .from(bookings)
      .where(eq(bookings.customerId, id))
      .then((r) => r[0]?.count ?? 0)
      .catch(() => 0),
    user.vendorId
      ? db
          .select({ total: sql<number>`coalesce(sum(${payments.vendorShareMinor}), 0)::bigint` })
          .from(payments)
          .innerJoin(bookings, eq(payments.bookingId, bookings.id))
          .where(eq(bookings.vendorId, user.vendorId))
          .then((r) => Number(r[0]?.total ?? 0))
          .catch(() => 0)
      : Promise.resolve(0),
    db
      .select({ id: exportJobs.id, state: exportJobs.state, createdAt: exportJobs.createdAt })
      .from(exportJobs)
      .where(eq(exportJobs.vendorId, id))
      .limit(5)
      .catch(() => [] as Array<{ id: string; state: string; createdAt: Date }>),
  ]);

  const joinedDate =
    user.joinedAt instanceof Date
      ? user.joinedAt.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })
      : String(user.joinedAt);

  return (
    <div>
      {/* Back link */}
      <Link
        href="/admin/users"
        className="mb-6 inline-flex items-center gap-1.5 text-[13px] font-medium text-mut hover:text-ink"
      >
        <ArrowLeft className="size-3.5" strokeWidth={1.75} />
        All users
      </Link>

      {/* Header */}
      <div className="mb-7">
        <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-gold-600">
          Admin console
        </p>
        <h1 className="mt-1 font-serif text-[clamp(1.5rem,2.5vw,2rem)] font-semibold text-ink">
          {user.status === "deleted" ? "Anonymised user (deleted)" : user.email}
        </h1>
        <div className="mt-2 flex items-center gap-2">
          <span
            className={`rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold capitalize ${STATUS_PILL[user.status] ?? "bg-surface-2 text-mut"}`}
          >
            {user.status}
          </span>
          {user.isAdmin && (
            <span className="rounded-full bg-gold-100 px-2.5 py-0.5 text-[11.5px] font-semibold text-butter-d">
              Admin
            </span>
          )}
        </div>
      </div>

      {/* Detail cards */}
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {/* Account info */}
        <div className="rounded-lg border border-line bg-surface p-5 shadow-soft">
          <p className="text-[11.5px] font-bold uppercase tracking-[0.1em] text-mut">
            Account
          </p>
          <dl className="mt-3 space-y-3">
            <div>
              <dt className="text-[12px] text-mut">Internal ID</dt>
              <dd className="mt-0.5 text-[12.5px] text-ink-2 break-all">{user.id}</dd>
            </div>
            <div>
              <dt className="text-[12px] text-mut">Clerk user ID</dt>
              <dd className="mt-0.5 text-[12.5px] text-ink-2 break-all">
                {user.status === "deleted" ? "Anonymised" : user.clerkUserId}
              </dd>
            </div>
            <div>
              <dt className="text-[12px] text-mut">Email</dt>
              <dd className="mt-0.5 text-[13px] text-ink">
                {user.status === "deleted" ? "Anonymised" : user.email}
              </dd>
            </div>
            <div>
              <dt className="text-[12px] text-mut">Joined</dt>
              <dd className="mt-0.5 text-[13px] text-ink-2">{joinedDate}</dd>
            </div>
          </dl>
        </div>

        {/* Roles */}
        <div className="rounded-lg border border-line bg-surface p-5 shadow-soft">
          <p className="text-[11.5px] font-bold uppercase tracking-[0.1em] text-mut">
            Roles
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            {user.roles.length === 0 ? (
              <span className="text-[13px] text-mut">No roles assigned</span>
            ) : (
              user.roles.map((role) => (
                <span
                  key={role}
                  className="rounded-full bg-sky px-2.5 py-0.5 text-[11.5px] font-semibold capitalize text-sky-d"
                >
                  {role}
                </span>
              ))
            )}
          </div>
        </div>

        {/* Vendor info */}
        {user.vendorId && (
          <div className="rounded-lg border border-line bg-surface p-5 shadow-soft">
            <p className="text-[11.5px] font-bold uppercase tracking-[0.1em] text-mut">
              Vendor profile
            </p>
            <dl className="mt-3 space-y-3">
              <div>
                <dt className="text-[12px] text-mut">Business</dt>
                <dd className="mt-0.5 text-[13px] text-ink">
                  {user.status === "deleted" ? "Anonymised" : (user.businessName ?? "—")}
                </dd>
              </div>
              <div>
                <dt className="text-[12px] text-mut">Vendor ID</dt>
                <dd className="mt-0.5 text-[12.5px] text-ink-2 break-all">
                  {user.vendorId}
                </dd>
              </div>
            </dl>
            <Link
              href={`/admin/vendors/${user.vendorId}`}
              className="mt-4 inline-flex items-center text-[12.5px] font-semibold text-leaf-700 hover:text-leaf-900"
            >
              View vendor profile →
            </Link>
          </div>
        )}

        {/* Activity & GDPR summary */}
        <div className="rounded-lg border border-line bg-surface p-5 shadow-soft">
          <p className="text-[11.5px] font-bold uppercase tracking-[0.1em] text-mut">
            Activity &amp; GDPR
          </p>
          <dl className="mt-3 space-y-3">
            <div>
              <dt className="text-[12px] text-mut">Bookings as customer</dt>
              <dd className="mt-0.5 font-serif text-[1.25rem] font-semibold text-ink tabular-nums">
                {bookingCountRow}
              </dd>
            </div>
            {user.vendorId && (
              <div>
                <dt className="text-[12px] text-mut">Vendor earnings (gross share)</dt>
                <dd className="mt-0.5 font-serif text-[1.25rem] font-semibold text-leaf-800 tabular-nums">
                  {new Intl.NumberFormat("en-GB", { style: "currency", currency: "GBP" }).format(
                    vendorEarningsRow / 100,
                  )}
                </dd>
              </div>
            )}
            <div>
              <dt className="text-[12px] text-mut">GDPR export requests</dt>
              <dd className="mt-1 text-[13px] text-ink-2">
                {gdprJobs.length === 0 ? (
                  <span className="text-mut">None</span>
                ) : (
                  <ul className="space-y-1">
                    {gdprJobs.map((j) => (
                      <li key={j.id} className="flex items-center justify-between text-[12px]">
                        <span className="capitalize">{j.state}</span>
                        <span className="text-mut">
                          {j.createdAt instanceof Date
                            ? j.createdAt.toLocaleDateString("en-GB")
                            : String(j.createdAt)}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </dd>
            </div>
          </dl>
        </div>
      </div>

      {/* Actions */}
      <div className="mt-8 flex flex-wrap items-center gap-3 border-t border-line pt-6">
        {canModerate && user.status !== "deleted" && (
          <AdminSuspendUserDialog
            userId={user.id}
            email={user.email}
            isSuspended={user.status === "suspended"}
          />
        )}
        {canImpersonate && user.status !== "deleted" && (
          <AdminImpersonateDialog
            userId={user.id}
            email={user.email}
            isAdmin={user.isAdmin}
          />
        )}
        {canDelete && (
          <AdminDeleteUserDialog
            userId={user.id}
            email={user.status === "deleted" ? "Anonymised user" : user.email}
            isDisabled={
              user.id === gate.session.identity.user.id ||
              user.adminRoles.includes("super_admin") ||
              user.status === "deleted"
            }
            disabledReason={
              user.id === gate.session.identity.user.id
                ? "Cannot delete your own account"
                : user.adminRoles.includes("super_admin")
                  ? "Super Admin accounts cannot be deleted directly"
                  : user.status === "deleted"
                    ? "User is already deleted"
                    : undefined
            }
          />
        )}
        {user.status !== "deleted" && (
          <a
            href={`https://dashboard.clerk.com/users/${user.clerkUserId}`}
            target="_blank"
            rel="noreferrer noopener"
            className="rounded-full border border-line-2 bg-surface-2 px-4 py-2 text-[13px] font-medium text-ink-2 hover:bg-surface hover:text-ink"
          >
            View in Clerk
          </a>
        )}
      </div>
    </div>
  );
}
