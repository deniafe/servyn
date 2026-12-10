"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAuth, UserButton } from "@clerk/nextjs";
import type { RoleContext } from "@servyn/shared";
import { RoleSwitcher } from "@/components/auth/RoleSwitcher";
import { NotificationsMenu } from "@/components/home/NotificationsMenu";
import { servynClerkAppearance } from "@/lib/clerk-appearance";

interface MeSummary {
  ok: boolean;
  roles?: RoleContext[];
  activeRole?: RoleContext;
}

export function HeaderAuthSlot() {
  const pathname = usePathname();
  const { isLoaded, isSignedIn } = useAuth();
  const [roles, setRoles] = React.useState<RoleContext[]>(["customer"]);
  const [activeRole, setActiveRole] = React.useState<RoleContext>("customer");
  const [syncDegraded, setSyncDegraded] = React.useState(false);

  React.useEffect(() => {
    if (!isSignedIn) return;
    let cancelled = false;
    fetch("/api/v1/me")
      .then((res) => (res.ok ? (res.json() as Promise<MeSummary>) : null))
      .then((data) => {
        if (cancelled || !data?.ok) return;
        setSyncDegraded(false);
        if (data.roles && data.roles.length > 0) setRoles(data.roles);
        if (data.activeRole) setActiveRole(data.activeRole);
      })
      .catch(() => {
        if (cancelled) return;
        setRoles(["customer"]);
        setActiveRole("customer");
        setSyncDegraded(true);
      });
    return () => {
      cancelled = true;
    };
  }, [isSignedIn, pathname]);

  if (!isLoaded) {
    return <div className="h-9 w-28 rounded-full bg-cream/10" aria-hidden="true" />;
  }

  if (!isSignedIn) {
    return (
      <div className="flex shrink-0 items-center gap-1.5">
        <Link
          href="/list"
          className="hidden shrink-0 whitespace-nowrap rounded-full px-3 py-1.5 text-[13.5px] font-medium text-cream-75 transition-colors hover:bg-cream/10 hover:text-cream xl:inline-flex"
        >
          List a service
        </Link>
        <Link
          href="/sign-in"
          className="shrink-0 whitespace-nowrap rounded-full px-3 py-1.5 text-[13.5px] font-medium text-cream-85 transition-colors hover:bg-cream/10 hover:text-cream"
        >
          Sign in
        </Link>
        <Link
          href="/sign-up"
          className="shrink-0 whitespace-nowrap rounded-full bg-linear-to-b from-grad-gold-1 to-grad-gold-2 px-4 py-1.5 text-[13px] font-semibold text-gold-ink shadow-gold transition-all hover:brightness-105"
        >
          Join
        </Link>
      </div>
    );
  }

  return (
    <div
      className="flex items-center gap-1.5 sm:gap-2"
      data-auth-degraded={syncDegraded ? "true" : undefined}
    >
      <NotificationsMenu />
      <div className="hidden sm:block">
        <RoleSwitcher roles={roles} activeRole={activeRole} />
      </div>
      <UserButton appearance={servynClerkAppearance} />
    </div>
  );
}
