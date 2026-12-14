import type { Metadata } from "next";
import Link from "next/link";
import { Bell, CheckCircle2, XCircle } from "lucide-react";
import { getDb } from "@servyn/db";
import { createIdentityRepository } from "@servyn/domain-identity";
import { asUserId } from "@servyn/core";
import { NotificationPreferencesSchema } from "@servyn/shared";
import { verifyUnsubscribeToken } from "@/lib/unsubscribe-token";

export const metadata: Metadata = {
  title: "Unsubscribe — Servyn",
  robots: { index: false, follow: false },
};

interface PageProps {
  searchParams: Promise<{ token?: string }>;
}

type UnsubscribeState =
  | { success: true; description: string }
  | { success: false; message: string };

async function resolveUnsubscribeState(token: string | undefined): Promise<UnsubscribeState> {
  if (!token) {
    return { success: false, message: "No unsubscribe token provided." };
  }

  const result = verifyUnsubscribeToken(token);
  if (!result) {
    return {
      success: false,
      message: "This unsubscribe link is invalid or has already expired.",
    };
  }

  const { userId, eventType } = result;

  const db = getDb();
  const repo = createIdentityRepository(db);
  const user = await repo.findUserById(asUserId(userId));
  if (!user) {
    return { success: false, message: "User account not found." };
  }

  const existing = NotificationPreferencesSchema.parse(user.notificationPreferences ?? {});

  if (eventType === "all") {
    const next = { ...existing, email: false };
    await repo.updateUserNotificationPreferences(asUserId(userId), next);
  } else {
    const next = {
      ...existing,
      overrides: {
        ...existing.overrides,
        [eventType]: { ...(existing.overrides?.[eventType] ?? {}), email: false },
      },
    };
    await repo.updateUserNotificationPreferences(asUserId(userId), next);
  }

  const description =
    eventType === "all"
      ? "all marketing and notification emails"
      : `"${eventType.replace(/_/g, " ")}" emails`;

  return { success: true, description };
}

export default async function UnsubscribePage({ searchParams }: PageProps) {
  const { token } = await searchParams;
  const state = await resolveUnsubscribeState(token);

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-cream px-6 py-16">
      <div className="w-full max-w-[460px] rounded-[22px] border border-line bg-surface p-8 shadow-soft text-center">
        <div className="mb-5 flex justify-center">
          {state.success ? (
            <div className="flex size-14 items-center justify-center rounded-full bg-leaf-50">
              <CheckCircle2 className="size-7 text-leaf-600" strokeWidth={1.75} aria-hidden="true" />
            </div>
          ) : (
            <div className="flex size-14 items-center justify-center rounded-full bg-blush">
              <XCircle className="size-7 text-blush-d" strokeWidth={1.75} aria-hidden="true" />
            </div>
          )}
        </div>

        {state.success ? (
          <>
            <h1 className="font-serif text-[1.4rem] font-semibold text-ink">
              You&apos;ve been unsubscribed
            </h1>
            <p className="mt-2 text-[14px] text-mut">
              You&apos;ve been removed from {state.description}.
            </p>
          </>
        ) : (
          <>
            <h1 className="font-serif text-[1.4rem] font-semibold text-ink">
              Invalid unsubscribe link
            </h1>
            <p className="mt-2 text-[14px] text-mut">{state.message}</p>
          </>
        )}

        <div className="mt-6 flex flex-col gap-3">
          <Link
            href="/account/notifications"
            className="inline-flex items-center justify-center gap-2 rounded-full bg-linear-to-b from-grad-gold-1 to-grad-gold-2 px-5 py-2.5 text-[13.5px] font-semibold text-gold-ink shadow-gold active:scale-[0.97]"
          >
            <Bell className="size-4" aria-hidden="true" />
            Manage notification preferences
          </Link>
          <Link href="/" className="text-[13px] text-mut hover:text-ink">
            Back to Servyn
          </Link>
        </div>
      </div>
    </div>
  );
}
