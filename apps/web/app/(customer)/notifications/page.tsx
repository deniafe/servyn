import { Suspense } from "react";
import type { Metadata } from "next";
import { NotificationsCentreClient } from "@/components/notifications/NotificationsCentreClient";

export const metadata: Metadata = {
  title: "Notifications — Servyn",
  robots: { index: false, follow: false },
};

export default function NotificationsPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-[720px]">
          <div className="mb-8 h-16 animate-pulse rounded-lg bg-surface" />
          <div className="h-64 animate-pulse rounded-[18px] bg-surface" />
        </div>
      }
    >
      <NotificationsCentreClient />
    </Suspense>
  );
}
