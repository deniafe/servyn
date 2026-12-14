"use client";
import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Bell,
  CalendarCheck,
  Check,
  FileText,
  Package,
  PoundSterling,
  Star,
  type LucideIcon,
} from "lucide-react";
import { motion } from "motion/react";
import { cn } from "@/lib/utils";
import { useNotifications } from "@/hooks/use-notifications";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import type { NotificationItem } from "@servyn/shared";

/** Map notification event type to an icon. */
function iconForType(type: string): LucideIcon {
  if (type.includes("booking") || type.includes("quote")) return CalendarCheck;
  if (type.includes("payout") || type.includes("auto_release")) return PoundSterling;
  if (type.includes("dispute")) return AlertTriangle;
  if (type.includes("review")) return Star;
  if (type.includes("order")) return Package;
  return FileText;
}

function formatShortDate(iso: string): string {
  try {
    return new Date(iso).toLocaleDateString("en-GB", {
      day: "numeric",
      month: "short",
    });
  } catch {
    return iso.slice(0, 10);
  }
}

export function NotificationsMenu() {
  const router = useRouter();
  const { items, unreadCount, markRead, markAllRead } = useNotifications(12);
  const [open, setOpen] = React.useState(false);

  // Support ?notifications=open query param to auto-open the popover.
  React.useEffect(() => {
    const param = new URLSearchParams(window.location.search).get("notifications");
    if (param !== "open") return;
    const frameId = window.requestAnimationFrame(() => {
      setOpen(true);
    });
    return () => window.cancelAnimationFrame(frameId);
  }, []);

  function handleSelectNotification(item: NotificationItem) {
    if (item.readAt === null) {
      void markRead(item.id);
    }
    setOpen(false);
    if (item.url) {
      router.push(item.url);
    }
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <motion.button
          type="button"
          whileTap={{ scale: 0.94 }}
          aria-label={
            unreadCount > 0 ? `Notifications (${unreadCount} unread)` : "Notifications"
          }
          aria-expanded={open}
          className="relative inline-flex size-9 cursor-pointer items-center justify-center rounded-full text-cream-75 transition-colors hover:bg-cream/10 hover:text-cream"
        >
          <Bell className="size-[18px]" aria-hidden="true" />
          {unreadCount > 0 && (
            <span className="absolute top-0.5 right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full border-2 border-leaf-900 bg-red px-1 text-[10px] font-extrabold text-cream tabular-nums">
              {unreadCount}
            </span>
          )}
        </motion.button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        sideOffset={12}
        className="z-[110] w-[360px] max-w-[calc(100vw-1.5rem)] overflow-hidden rounded-[20px] border border-line bg-surface p-0 text-ink shadow-[0_24px_60px_rgba(7,30,22,0.34)] ring-0"
      >
        <div className="flex items-center justify-between border-b border-line px-5 py-3.5">
          <h2 className="font-serif text-[16px] font-semibold text-ink">Notifications</h2>
          {items.length > 0 ? (
            <button
              type="button"
              disabled={unreadCount === 0}
              onClick={() => void markAllRead()}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-line bg-surface-2 px-3 py-1 text-[12px] font-medium text-ink-2 transition-colors hover:border-line-2 hover:text-ink disabled:cursor-default disabled:opacity-45"
            >
              <Check className="size-3.5" strokeWidth={2} aria-hidden="true" />
              <span>Mark all read</span>
            </button>
          ) : null}
        </div>
        {items.length === 0 ? (
          <div className="px-5 py-8 text-center">
            <p className="font-serif text-sm font-semibold text-ink">You&apos;re all caught up</p>
            <p className="mt-1 text-xs text-mut">
              Bookings, payouts, and updates will appear here.
            </p>
          </div>
        ) : (
          <>
            <div className="max-h-[380px] divide-y divide-line overflow-y-auto">
              {items.map((item) => {
                const Icon = iconForType(item.type);
                const unread = item.readAt === null;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelectNotification(item)}
                    className={cn(
                      "flex w-full cursor-pointer items-start gap-3.5 px-5 py-4 text-left transition-colors",
                      unread
                        ? "bg-gold-50/80 hover:bg-gold-50"
                        : "bg-surface hover:bg-surface-2",
                    )}
                  >
                    <span className="flex size-10 shrink-0 items-center justify-center rounded-[12px] bg-leaf-900 text-gold-300">
                      <Icon className="size-[18px]" strokeWidth={1.75} aria-hidden="true" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="text-[14px] font-semibold text-ink">
                          {item.title ?? item.type.replace(/_/g, " ")}
                        </span>
                        {unread && (
                          <span
                            aria-label="Unread"
                            className="size-2 shrink-0 rounded-full bg-gold-500"
                          />
                        )}
                      </div>
                      {item.body ? (
                        <p className="mt-0.5 text-[12.5px] leading-[1.45] text-mut">
                          {item.body}
                        </p>
                      ) : null}
                      <p className="mt-1.5 text-[11.5px] text-placeholder tabular-nums">
                        {formatShortDate(item.createdAt)}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
            <div className="border-t border-line px-5 py-3">
              <Link
                href="/notifications"
                onClick={() => setOpen(false)}
                className="block w-full text-center text-[12.5px] font-medium text-leaf-600 hover:text-leaf-700"
              >
                View all notifications →
              </Link>
            </div>
          </>
        )}
      </PopoverContent>
    </Popover>
  );
}
