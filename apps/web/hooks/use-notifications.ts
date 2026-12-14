"use client";
import * as React from "react";
import type { NotificationItem } from "@servyn/shared";

interface UseNotificationsResult {
  items: NotificationItem[];
  unreadCount: number;
  nextCursor: string | null;
  isLoading: boolean;
  loadMore: () => Promise<void>;
  markRead: (id: string) => Promise<void>;
  markAllRead: () => Promise<void>;
  refresh: () => void;
}

async function fetchNotificationsPage(
  limit: number,
  before?: string,
): Promise<{ items: NotificationItem[]; nextCursor: string | null }> {
  const params = new URLSearchParams({ limit: String(limit) });
  if (before) params.set("before", before);
  const res = await fetch(`/api/v1/notifications?${params.toString()}`, {
    credentials: "same-origin",
  });
  if (!res.ok) return { items: [], nextCursor: null };
  const json = (await res.json()) as {
    ok: boolean;
    data?: { items: NotificationItem[]; nextCursor: string | null };
  };
  return json.ok && json.data ? json.data : { items: [], nextCursor: null };
}

export function useNotifications(initialLimit = 12): UseNotificationsResult {
  const [items, setItems] = React.useState<NotificationItem[]>([]);
  const [nextCursor, setNextCursor] = React.useState<string | null>(null);
  const [isLoading, setIsLoading] = React.useState(false);

  // Manual refresh trigger.
  const [refreshTick, setRefreshTick] = React.useState(0);

  // Trigger a refresh externally.
  const refresh = React.useCallback(() => {
    setRefreshTick((t) => t + 1);
  }, []);

  // Load on mount and whenever refreshTick changes.
  // State updates are batched inside the async callback to avoid
  // the react-hooks/set-state-in-effect synchronous setState restriction.
  React.useEffect(() => {
    let cancelled = false;
    fetchNotificationsPage(initialLimit).then((result) => {
      if (cancelled) return;
      React.startTransition(() => {
        setIsLoading(false);
        setItems(result.items);
        setNextCursor(result.nextCursor);
      });
    }).catch(() => {
      if (!cancelled) {
        React.startTransition(() => setIsLoading(false));
      }
    });
    return () => {
      cancelled = true;
    };
  }, [initialLimit, refreshTick]);

  // Reload on window focus.
  React.useEffect(() => {
    const onFocus = () => setRefreshTick((t) => t + 1);
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, []);

  // Poll every 60 seconds.
  React.useEffect(() => {
    const timer = setInterval(() => setRefreshTick((t) => t + 1), 60_000);
    return () => clearInterval(timer);
  }, []);

  const loadMore = React.useCallback(async () => {
    if (!nextCursor) return;
    setIsLoading(true);
    try {
      const result = await fetchNotificationsPage(20, nextCursor);
      setItems((prev) => {
        const ids = new Set(prev.map((i) => i.id));
        const deduped = result.items.filter((i) => !ids.has(i.id));
        return [...prev, ...deduped];
      });
      setNextCursor(result.nextCursor);
    } finally {
      setIsLoading(false);
    }
  }, [nextCursor]);

  const markRead = React.useCallback(async (id: string) => {
    // Optimistic update.
    setItems((prev) =>
      prev.map((item) =>
        item.id === id ? { ...item, readAt: new Date().toISOString() } : item,
      ),
    );
    await fetch(`/api/v1/notifications/${id}/read`, {
      method: "PATCH",
      credentials: "same-origin",
    });
  }, []);

  const markAllRead = React.useCallback(async () => {
    const now = new Date().toISOString();
    // Optimistic update.
    setItems((prev) => prev.map((item) => ({ ...item, readAt: item.readAt ?? now })));
    await fetch("/api/v1/notifications/read-all", {
      method: "PATCH",
      credentials: "same-origin",
    });
  }, []);

  const unreadCount = items.filter((item) => item.readAt === null).length;

  return { items, unreadCount, nextCursor, isLoading, loadMore, markRead, markAllRead, refresh };
}
