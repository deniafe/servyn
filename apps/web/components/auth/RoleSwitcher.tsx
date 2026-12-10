"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, ChevronDown, MessageSquare, Plus } from "lucide-react";
import type { RoleContext } from "@servyn/shared";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

export interface RoleSwitcherProps {
  roles: RoleContext[];
  activeRole: RoleContext;
}

const ROLE_LABELS: Record<RoleContext, string> = {
  customer: "Customer",
  vendor: "Vendor",
  seller: "Seller",
  admin: "Admin",
};

const ROLE_DESTINATIONS: Record<RoleContext, string> = {
  customer: "/dashboard",
  vendor: "/vendor",
  seller: "/seller",
  admin: "/admin",
};

export function RoleSwitcher({ roles, activeRole }: RoleSwitcherProps) {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [optimisticRole, setOptimisticRole] = React.useState<RoleContext | null>(null);
  const [switching, setSwitching] = React.useState(false);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);

  const current = switching && optimisticRole ? optimisticRole : activeRole;

  async function handleSelect(role: RoleContext) {
    if (switching) return;
    setErrorMessage(null);
    setOptimisticRole(role);
    setSwitching(true);
    setOpen(false);
    try {
      if (!roles.includes(role)) {
        router.push(`/onboarding/${role}`);
        return;
      }
      const res = await fetch("/api/v1/auth/role", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role }),
      });
      if (res.ok) {
        router.push(ROLE_DESTINATIONS[role]);
        router.refresh();
      } else {
        setOptimisticRole(null);
        setErrorMessage("Could not switch role");
      }
    } catch {
      setOptimisticRole(null);
      setErrorMessage("Network error");
    } finally {
      setSwitching(false);
    }
  }

  const displayedRoles: RoleContext[] = [
    "customer",
    "vendor",
    "seller",
    ...(roles.includes("admin") ? (["admin"] as const) : []),
  ];

  return (
    <div className="inline-flex items-center gap-2">
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <button
            type="button"
            disabled={switching}
            aria-label="Active role context"
            aria-expanded={open}
            className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full border border-cream-line bg-leaf-950/80 px-3 text-[13px] font-medium text-cream transition-colors hover:border-gold-400/50 hover:bg-leaf-950 disabled:opacity-60"
          >
            <span className="size-1.5 rounded-full bg-gold-400" aria-hidden="true" />
            <span>{ROLE_LABELS[current]}</span>
            <ChevronDown
              className={cn(
                "size-3.5 text-cream-60 transition-transform duration-200",
                open && "rotate-180",
              )}
              aria-hidden="true"
            />
          </button>
        </PopoverTrigger>
        <PopoverContent
          align="end"
          sideOffset={10}
          className="z-[110] w-60 rounded-[16px] border border-line bg-surface p-2 text-ink shadow-modal ring-0"
        >
          <p className="px-2.5 pt-1 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-mut">
            Switch workspace
          </p>
          <div className="flex flex-col gap-0.5">
            {displayedRoles.map((role) => {
              const isUnlocked = roles.includes(role);
              const isActive = isUnlocked && role === current;
              return (
                <button
                  key={role}
                  type="button"
                  disabled={switching}
                  onClick={() => void handleSelect(role)}
                  className={cn(
                    "flex w-full cursor-pointer items-center justify-between rounded-[10px] px-2.5 py-2 text-left text-[13.5px] transition-colors",
                    isActive
                      ? "bg-leaf-50 font-semibold text-leaf-900"
                      : isUnlocked
                        ? "font-medium text-ink hover:bg-surface-2"
                        : "font-medium text-ink-2 hover:bg-surface-2",
                  )}
                >
                  <span>{ROLE_LABELS[role]}</span>
                  {isActive ? (
                    <Check className="size-3.5 text-leaf-700" aria-hidden="true" />
                  ) : !isUnlocked ? (
                    <span className="text-[11px] font-semibold text-leaf-700">Set up</span>
                  ) : null}
                </button>
              );
            })}
          </div>

          <div className="my-1.5 h-px bg-line" />

          <div className="flex flex-col gap-0.5">
            <Link
              href="/messages"
              onClick={() => setOpen(false)}
              className="flex items-center gap-2.5 rounded-[10px] px-2.5 py-2 text-[13.5px] font-medium text-ink transition-colors hover:bg-surface-2"
            >
              <MessageSquare className="size-4 text-leaf-700" aria-hidden="true" />
              <span>Messages</span>
            </Link>
            <Link
              href="/list"
              onClick={() => setOpen(false)}
              className="flex items-center gap-2.5 rounded-[10px] px-2.5 py-2 text-[13.5px] font-medium text-ink transition-colors hover:bg-surface-2"
            >
              <Plus className="size-4 text-leaf-700" aria-hidden="true" />
              <span>List a service or product</span>
            </Link>
          </div>
        </PopoverContent>
      </Popover>

      {errorMessage ? (
        <span role="alert" className="text-[11px] font-semibold text-gold-300">
          {errorMessage}
        </span>
      ) : null}
    </div>
  );
}
