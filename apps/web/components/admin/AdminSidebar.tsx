"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useClerk } from "@clerk/nextjs";
import {
  hasAdminPermission,
  hasAnyAdminPermission,
  type AdminPermission,
  type AdminRole,
} from "@servyn/shared";
import {
  AlertTriangle,
  BarChart2,
  Bell,
  BookOpen,
  CalendarCheck,
  ClipboardList,
  CreditCard,
  FileText,
  Inbox,
  LayoutDashboard,
  Layers,
  ListChecks,
  Lock,
  LogOut,
  Package,
  Scale,
  ShieldAlert,
  ShieldCheck,
  Star,
  Store,
  Timer,
  UserPlus,
  Users,
  X,
  Menu,
} from "lucide-react";

interface BadgeCounts {
  openDisputes?: number;
  pendingVerifications?: number;
  openSafeguarding?: number;
  pendingReviews?: number;
  openSupportTickets?: number;
  openUserReports?: number;
}

interface Props {
  badgeCounts?: BadgeCounts;
  adminRoles?: AdminRole[];
}

interface NavItem {
  label: string;
  href: string;
  icon: React.ElementType;
  permission: AdminPermission | readonly AdminPermission[];
  badge?: number;
}

function canSeeNavItem(adminRoles: readonly AdminRole[], item: NavItem): boolean {
  return Array.isArray(item.permission)
    ? hasAnyAdminPermission(adminRoles, item.permission)
    : hasAdminPermission(adminRoles, item.permission as AdminPermission);
}

function NavSection({ title, items, pathname, queueParam, onClose, collapsed }: {
  title: string;
  items: NavItem[];
  pathname: string;
  queueParam: string | null;
  onClose?: () => void;
  collapsed?: boolean;
}) {
  if (items.length === 0) return null;
  return (
    <div className="mb-4">
      {!collapsed && (
        <p className="mb-1 px-3 text-[10px] font-bold uppercase tracking-[0.14em] text-cream/40">
          {title}
        </p>
      )}
      {items.map((item) => {
        const Icon = item.icon;
        const isActive =
          item.href === "/admin"
            ? pathname === "/admin"
            : item.href === "/admin/support?queue=listing_reports"
              ? pathname === "/admin/support" && queueParam === "listing_reports"
              : item.href === "/admin/support"
                ? (pathname === "/admin/support" && queueParam !== "listing_reports") ||
                  pathname.startsWith("/admin/support/")
                : pathname === item.href || pathname.startsWith(item.href + "/");
        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={onClose}
            title={collapsed ? item.label : undefined}
            aria-label={collapsed ? item.label : undefined}
            className={`flex items-center ${collapsed ? "justify-center px-2" : "gap-2.5 px-3"} rounded-md py-2 text-[13.5px] font-medium transition-colors ${
              isActive
                ? "bg-cream/10 text-gold-300"
                : "text-cream/70 hover:bg-cream/8 hover:text-cream"
            }`}
          >
            <Icon className="size-4 shrink-0" aria-hidden />
            {!collapsed && <span className="flex-1 truncate">{item.label}</span>}
            {!collapsed && item.badge !== undefined && item.badge > 0 && (
              <span className="rounded-full bg-blush px-1.5 py-0.5 text-[10px] font-bold leading-none text-blush-d tabular-nums">
                {item.badge > 99 ? "99+" : item.badge}
              </span>
            )}
          </Link>
        );
      })}
    </div>
  );
}

export function AdminSidebar({
  badgeCounts = {},
  adminRoles = [],
  onClose,
  collapsed = false,
}: Props & { onClose?: () => void; collapsed?: boolean }) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const queueParam = searchParams.get("queue");
  const { signOut } = useClerk();

  const allQueueItems: NavItem[] = [
    { label: "Dashboard", href: "/admin", icon: LayoutDashboard, permission: "admin.dashboard.read" },
    {
      label: "Dispute console",
      href: "/admin/disputes",
      icon: Scale,
      permission: "admin.disputes.resolve",
      badge: badgeCounts.openDisputes,
    },
    {
      label: "Verification queue",
      href: "/admin/verification",
      icon: ShieldCheck,
      permission: "admin.verifications.review",
      badge: badgeCounts.pendingVerifications,
    },
    {
      label: "Safety reports",
      href: "/admin/safety",
      icon: AlertTriangle,
      permission: "admin.safety.manage",
      badge: badgeCounts.openSafeguarding,
    },
    {
      label: "Review moderation",
      href: "/admin/reviews",
      icon: Star,
      permission: "admin.reviews.moderate",
      badge: badgeCounts.pendingReviews,
    },
    {
      label: "Support inbox",
      href: "/admin/support",
      icon: Inbox,
      permission: "admin.support.read",
      badge: badgeCounts.openSupportTickets,
    },
    {
      label: "User reports",
      href: "/admin/support?queue=listing_reports",
      icon: AlertTriangle,
      permission: "admin.reports.read",
      badge: badgeCounts.openUserReports,
    },
    { label: "Listings / moderation", href: "/admin/listings", icon: ListChecks, permission: "admin.listings.moderate" },
  ];
  const queueItems = allQueueItems.filter((item) => canSeeNavItem(adminRoles, item));

  const allEntitiesItems: NavItem[] = [
    { label: "Vendors & sellers", href: "/admin/vendors", icon: Store, permission: "admin.vendors.read" },
    { label: "User management", href: "/admin/users", icon: Users, permission: "admin.users.read" },
    { label: "Booking oversight", href: "/admin/bookings", icon: CalendarCheck, permission: "admin.bookings.read" },
    { label: "Payments & payouts", href: "/admin/payments", icon: CreditCard, permission: "admin.payments.read" },
    { label: "Order management", href: "/admin/orders", icon: Package, permission: "admin.orders.read" },
  ];
  const entitiesItems = allEntitiesItems.filter((item) => canSeeNavItem(adminRoles, item));

  const allConfigItems: NavItem[] = [
    { label: "Policy & fees", href: "/admin/policy", icon: FileText, permission: ["admin.policy.manage", "admin.fee_config.manage", "admin.fee_waivers.manage"] },
    { label: "Taxonomy", href: "/admin/taxonomy", icon: Layers, permission: "admin.taxonomy.manage" },
    { label: "SLA settings", href: "/admin/sla", icon: Timer, permission: "admin.sla.manage" },
    { label: "Notification templates", href: "/admin/notification-templates", icon: Bell, permission: "admin.notifications.read" },
    { label: "Analytics", href: "/admin/analytics", icon: BarChart2, permission: "admin.analytics.read" },
    { label: "Recruitment", href: "/admin/recruitment", icon: UserPlus, permission: "admin.recruitment.manage" },
  ];
  const configItems = allConfigItems.filter((item) => canSeeNavItem(adminRoles, item));

  const allOpsItems: NavItem[] = [
    { label: "Admin users", href: "/admin/admin-users", icon: ShieldAlert, permission: "admin.admins.manage" },
    { label: "Audit log", href: "/admin/audit", icon: ClipboardList, permission: "admin.audit.read" },
    { label: "Data rights", href: "/admin/data-rights", icon: Lock, permission: "admin.data_rights.manage" },
    { label: "Ops playbooks", href: "/admin/ops", icon: BookOpen, permission: "admin.ops.read" },
  ];
  const opsItems = allOpsItems.filter((item) => canSeeNavItem(adminRoles, item));

  return (
    <div className="flex h-full flex-col overflow-y-auto">
      <div aria-hidden="true" className="h-[6px] w-full shrink-0" style={{ background: "var(--sv-kente)" }} />
      {/* Header */}
      <div className={`flex items-center ${collapsed ? "justify-center px-2" : "justify-between px-4"} border-b border-cream/10 py-4`}>
        {collapsed ? (
          <span className="font-serif text-[16px] font-semibold text-cream">
            S<span className="text-gold-400">y</span>
          </span>
        ) : (
          <div>
            <span className="font-serif text-[18px] font-semibold tracking-tight text-cream">
              Serv<span className="text-gold-400">yn</span>
            </span>
            <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-cream/40">
              Admin console
            </p>
          </div>
        )}
        {onClose && !collapsed && (
          <button
            onClick={onClose}
            className="rounded-md p-1 text-cream/60 hover:text-cream lg:hidden"
            aria-label="Close navigation"
          >
            <X className="size-4" />
          </button>
        )}
      </div>

      {/* Nav */}
      <nav className="flex-1 px-2 py-4">
        <NavSection title="Queues" items={queueItems} pathname={pathname} queueParam={queueParam} onClose={onClose} collapsed={collapsed} />
        <NavSection title="Entities" items={entitiesItems} pathname={pathname} queueParam={queueParam} onClose={onClose} collapsed={collapsed} />
        <NavSection title="Configuration" items={configItems} pathname={pathname} queueParam={queueParam} onClose={onClose} collapsed={collapsed} />
        <NavSection title="System" items={opsItems} pathname={pathname} queueParam={queueParam} onClose={onClose} collapsed={collapsed} />
      </nav>

      {/* Sign out */}
      <div className="border-t border-cream/10 px-2 py-3">
        <button
          type="button"
          onClick={() => void signOut({ redirectUrl: "/admin-login" })}
          title={collapsed ? "Sign out" : undefined}
          aria-label="Sign out"
          className={`flex w-full cursor-pointer items-center ${collapsed ? "justify-center px-2" : "gap-2.5 px-3"} rounded-md py-2 text-[13.5px] font-medium text-cream/70 transition-colors hover:bg-cream/8 hover:text-cream`}
        >
          <LogOut className="size-4 shrink-0" aria-hidden="true" />
          {!collapsed && <span>Sign out</span>}
        </button>
      </div>
    </div>
  );
}

export function AdminSidebarToggle({ onClick }: { onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className="inline-flex size-9 items-center justify-center rounded-md border border-line-2 text-ink-2 hover:bg-surface-2 hover:text-ink lg:hidden"
      aria-label="Open navigation"
    >
      <Menu className="size-4" />
    </button>
  );
}
