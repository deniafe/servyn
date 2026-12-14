"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { UserButton } from "@clerk/nextjs";
import { Menu, Plus, X } from "lucide-react";
import type { RoleContext } from "@servyn/shared";
import { RoleSwitcher } from "@/components/auth/RoleSwitcher";
import { BrandLogo } from "@/components/brand/BrandLogo";
import { ClientNotificationsBell } from "@/components/home/ClientNotificationsBell";
import { ImpersonationBanner } from "@/components/auth/ImpersonationBanner";
import { servynClerkAppearance } from "@/lib/clerk-appearance";
import { cn } from "@/lib/utils";

export interface AuthenticatedShellHeaderProps {
  roles: RoleContext[];
  activeRole: RoleContext;
  impersonatedBy?: {
    targetEmail: string;
    expiresAt: number;
  };
}

const SHELL_LINKS = [
  { href: "/dashboard", label: "Dashboard" },
  { href: "/services", label: "Services" },
  { href: "/market", label: "Market" },
  { href: "/messages", label: "Messages" },
  { href: "/account", label: "Account" },
] as const;

export function AuthenticatedShellHeader({
  roles,
  activeRole,
  impersonatedBy,
}: AuthenticatedShellHeaderProps) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = React.useState(false);

  return (
    <header className="sticky top-0 z-[100] bg-leaf-900 text-cream shadow-soft">
      {impersonatedBy && (
        <ImpersonationBanner
          targetEmail={impersonatedBy.targetEmail}
          expiresAt={impersonatedBy.expiresAt}
        />
      )}
      <div aria-hidden="true" className="h-1.5 w-full" style={{ background: "var(--sv-kente)" }} />
      <div className="mx-auto flex h-[calc(var(--sv-hdr-h)-6px)] max-w-[1240px] items-center justify-between gap-4 px-4 sm:px-6 md:grid md:grid-cols-[1fr_auto_1fr]">
        <Link
          href="/"
          aria-label="Servyn home"
          className="flex shrink-0 items-center justify-self-start"
        >
          <BrandLogo className="h-7 sm:h-8" />
        </Link>

        <nav
          aria-label="Shell navigation"
          className="hidden items-center gap-1 justify-self-center md:flex"
        >
          {SHELL_LINKS.map((item) => {
            const isActive = pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={isActive ? "page" : undefined}
                className={cn(
                  "rounded-full px-3 py-1.5 text-[14px] font-medium transition-colors",
                  isActive
                    ? "bg-cream/10 text-gold-300"
                    : "text-cream-75 hover:bg-cream/8 hover:text-cream",
                )}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="flex items-center gap-2 justify-self-end">
          <Link
            href="/list"
            aria-current={pathname.startsWith("/list") ? "page" : undefined}
            className={cn(
              "hidden h-9 shrink-0 items-center whitespace-nowrap rounded-full border px-3.5 text-[13px] font-semibold transition-colors lg:inline-flex",
              pathname.startsWith("/list")
                ? "border-gold-400/60 bg-gold-15 text-gold-300"
                : "border-cream-line bg-cream/10 text-cream hover:border-gold-400/50 hover:bg-cream/15",
            )}
          >
            List a service
          </Link>
          <RoleSwitcher roles={roles} activeRole={activeRole} />
          <ClientNotificationsBell />
          <UserButton appearance={servynClerkAppearance} />
          <button
            type="button"
            aria-label={mobileOpen ? "Close navigation menu" : "Open navigation menu"}
            aria-expanded={mobileOpen}
            onClick={() => setMobileOpen((prev) => !prev)}
            className="inline-flex size-9 cursor-pointer items-center justify-center rounded-full text-cream-75 hover:bg-cream/10 hover:text-cream md:hidden"
          >
            {mobileOpen ? (
              <X className="size-5" aria-hidden="true" />
            ) : (
              <Menu className="size-5" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {mobileOpen ? (
        <nav
          aria-label="Mobile shell navigation"
          className="border-t border-cream-line bg-leaf-950 px-4 py-3 md:hidden"
        >
          <div className="flex flex-col gap-1">
            {SHELL_LINKS.map((item) => {
              const isActive = pathname.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  className={cn(
                    "rounded-lg px-3 py-2 text-sm font-semibold transition-colors",
                    isActive
                      ? "bg-leaf-800 text-gold-300"
                      : "text-cream-85 hover:bg-leaf-900 hover:text-cream",
                  )}
                >
                  {item.label}
                </Link>
              );
            })}
            <Link
              href="/list"
              onClick={() => setMobileOpen(false)}
              className="mt-1 inline-flex items-center justify-center gap-1.5 rounded-full bg-linear-to-b from-grad-gold-1 to-grad-gold-2 px-4 py-2 text-xs font-bold text-gold-ink shadow-gold"
            >
              <Plus className="size-3.5" aria-hidden="true" />
              <span>List a service or product</span>
            </Link>
          </div>
        </nav>
      ) : null}
    </header>
  );
}
