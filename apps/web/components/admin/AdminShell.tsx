"use client";

import * as React from "react";
import type { AdminRole } from "@servyn/shared";
import { AdminSidebar, AdminSidebarToggle } from "./AdminSidebar";

interface BadgeCounts {
  openDisputes?: number;
  pendingVerifications?: number;
  openSafeguarding?: number;
  pendingReviews?: number;
  openSupportTickets?: number;
  openUserReports?: number;
}

interface Props {
  children: React.ReactNode;
  badgeCounts?: BadgeCounts;
  adminRoles?: AdminRole[];
}

export function AdminShell({ children, badgeCounts, adminRoles = [] }: Props) {
  const [sidebarOpen, setSidebarOpen] = React.useState(false);

  return (
    <div className="flex min-h-screen">
      {/* Sidebar — tablet icon rail (md..lg) */}
      <aside className="hidden w-16 shrink-0 border-r border-cream/10 bg-leaf-900 md:block lg:hidden">
        <div className="sticky top-0 h-screen">
          <AdminSidebar badgeCounts={badgeCounts} adminRoles={adminRoles} collapsed />
        </div>
      </aside>

      {/* Sidebar — desktop fixed */}
      <aside className="hidden w-[240px] shrink-0 border-r border-cream/10 bg-leaf-900 lg:block">
        <div className="sticky top-0 h-screen">
          <AdminSidebar badgeCounts={badgeCounts} adminRoles={adminRoles} />
        </div>
      </aside>

      {/* Mobile drawer overlay */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-[200] bg-leaf-950/55 backdrop-blur-xs lg:hidden"
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Mobile sidebar drawer */}
      <aside
        className={`fixed inset-y-0 left-0 z-[200] w-[240px] border-r border-cream/10 bg-leaf-900 transition-transform duration-200 lg:hidden ${
          sidebarOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <AdminSidebar badgeCounts={badgeCounts} adminRoles={adminRoles} onClose={() => setSidebarOpen(false)} />
      </aside>

      {/* Main content */}
      <div className="flex flex-1 flex-col min-w-0">
        {/* Mobile top bar */}
        <div className="flex items-center gap-3 border-b border-line bg-surface px-4 py-3 lg:hidden">
          <AdminSidebarToggle onClick={() => setSidebarOpen(true)} />
          <span className="font-serif text-[16px] font-semibold text-ink">
            Serv<span className="text-leaf-700">yn</span>{" "}
            <span className="text-[12px] font-normal text-mut">Admin</span>
          </span>
        </div>
        <main className="flex-1 px-6 py-8 max-[720px]:px-4">
          {children}
        </main>
      </div>
    </div>
  );
}
