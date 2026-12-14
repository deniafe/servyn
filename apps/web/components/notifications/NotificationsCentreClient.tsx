"use client";
import * as React from "react";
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
import { cn } from "@/lib/utils";
import { useNotifications } from "@/hooks/use-notifications";
import type { NotificationItem } from "@servyn/shared";

function iconForType(type: string): LucideIcon {
  if (type.includes("booking") || type.includes("quote")) return CalendarCheck;
  if (type.includes("payout") || type.includes("auto_release")) return PoundSterling;
  if (type.includes("dispute")) return AlertTriangle;
  if (type.includes("review")) return Star;
  if (type.includes("order")) return Package;
  return FileText;
}

function groupByDate(items: NotificationItem[]): Array<{ label: string; items: NotificationItem[] }> {
  const groups: Map<string, NotificationItem[]> = new Map();
  const now = new Date();
  const today = now.toDateString();
  const yesterday = new Date(now.getTime() - 86_400_000).toDateString();

  for (const item of items) {
    const d = new Date(item.createdAt);
    let label: string;
    if (d.toDateString() === today) {
      label = "Today";
    } else if (d.toDateString() === yesterday) {
      label = "Yesterday";
    } else {
      label = d.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" });
    }
    const existing = groups.get(label) ?? [];
    existing.push(item);
    groups.set(label, existing);
  }

  return Array.from(groups.entries()).map(([label, items]) => ({ label, items }));
}

export function NotificationsCentreClient() {
  const { items, unreadCount, nextCursor, isLoading, loadMore, markRead, markAllRead } =
    useNotifications(20);

  const groups = groupByDate(items);

  return (
    <div className="mx-auto max-w-[720px]">
      {/* Page header */}
      <div className="mb-8 flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-gold-600">
            Customer account
          </p>
          <h1 className="mt-1.5 flex items-center gap-3 font-serif text-[clamp(1.5rem,2.5vw,2rem)] font-semibold leading-[1.15] tracking-[-0.02em] text-ink">
            Notifications
            {unreadCount > 0 && (
              <span className="rounded-full bg-gold-100 px-3 py-0.5 font-sans text-[14px] font-bold text-butter-d">
                {unreadCount} unread
              </span>
            )}
          </h1>
          <p className="mt-1 text-[13.5px] text-mut">
            Bookings, payouts, disputes, and account updates.
          </p>
        </div>
        {unreadCount > 0 && (
          <button
            type="button"
            onClick={() => void markAllRead()}
            className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface px-4 py-2 text-[13px] font-medium text-ink-2 transition-colors hover:border-line-2 hover:text-ink"
          >
            <Check className="size-4" strokeWidth={2} aria-hidden="true" />
            Mark all read
          </button>
        )}
      </div>

      {/* Content */}
      {items.length === 0 && !isLoading ? (
        <div className="flex flex-col items-center justify-center rounded-[18px] border border-dashed border-line bg-surface py-16 text-center shadow-soft">
          <div className="mb-4 flex size-14 items-center justify-center rounded-full bg-gold-100">
            <Bell className="size-6 text-gold-500" strokeWidth={1.75} aria-hidden="true" />
          </div>
          <h2 className="font-serif text-[1.2rem] font-semibold text-ink">
            You&apos;re all caught up
          </h2>
          <p className="mt-2 max-w-[300px] text-[13.5px] text-mut">
            Bookings, payouts, and account updates will appear here.
          </p>
        </div>
      ) : (
        <div className="rounded-[18px] border border-line bg-surface shadow-soft overflow-hidden">
          {groups.map((group) => (
            <div key={group.label}>
              <div className="bg-surface-2 px-5 py-2.5">
                <p className="text-[11px] font-bold uppercase tracking-[0.1em] text-mut">
                  {group.label}
                </p>
              </div>
              <div className="divide-y divide-line">
                {group.items.map((item) => {
                  const Icon = iconForType(item.type);
                  const unread = item.readAt === null;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        if (unread) void markRead(item.id);
                      }}
                      className={cn(
                        "flex w-full items-start gap-4 px-5 py-4 text-left transition-colors",
                        unread
                          ? "bg-gold-50/60 hover:bg-gold-50"
                          : "bg-surface hover:bg-surface-2",
                      )}
                    >
                      <span className="flex size-10 shrink-0 items-center justify-center rounded-[12px] bg-leaf-900 text-gold-300">
                        <Icon
                          className="size-[18px]"
                          strokeWidth={1.75}
                          aria-hidden="true"
                        />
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
                          <p className="mt-0.5 text-[13px] leading-[1.5] text-ink-2">
                            {item.body}
                          </p>
                        ) : null}
                        <p className="mt-1.5 text-[11.5px] text-mut tabular-nums">
                          {new Date(item.createdAt).toLocaleTimeString("en-GB", {
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Load more */}
      {nextCursor && (
        <div className="mt-6 flex justify-center">
          <button
            type="button"
            disabled={isLoading}
            onClick={() => void loadMore()}
            className="rounded-full border border-line bg-surface px-6 py-2.5 text-[13.5px] font-medium text-ink-2 transition-colors hover:border-line-2 hover:text-ink disabled:opacity-60"
          >
            {isLoading ? "Loading…" : "Load more"}
          </button>
        </div>
      )}
    </div>
  );
}
