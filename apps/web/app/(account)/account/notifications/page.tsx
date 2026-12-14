import { Suspense } from "react";
import type { Metadata } from "next";
import { requireAuth } from "@/lib/auth";
import { getDb } from "@servyn/db";
import { createIdentityRepository } from "@servyn/domain-identity";
import { asUserId } from "@servyn/core";
import { NotificationPreferencesSchema } from "@servyn/shared";
import { NotificationPreferencesClient } from "@/components/notifications/NotificationPreferencesClient";

export const metadata: Metadata = {
  title: "Notification preferences — Servyn",
  robots: { index: false, follow: false },
};

async function PreferencesContent() {
  const session = await requireAuth();
  const db = getDb();
  const repo = createIdentityRepository(db);
  const user = await repo.findUserById(asUserId(session.identity.user.id as string));
  const prefs = NotificationPreferencesSchema.parse(user?.notificationPreferences ?? {});

  return <NotificationPreferencesClient initialPreferences={prefs} />;
}

export default function AccountNotificationsPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-[720px]">
          <div className="mb-8 h-16 animate-pulse rounded-lg bg-surface" />
          <div className="h-64 animate-pulse rounded-[18px] bg-surface" />
        </div>
      }
    >
      <PreferencesContent />
    </Suspense>
  );
}
