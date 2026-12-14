import "server-only";
import { Suspense } from "react";
import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { redirect } from "next/navigation";
import { requireAuth } from "@/lib/auth";
import { getDb } from "@servyn/db";
import { createMessagingRepository } from "@servyn/domain-messaging";
import { BlockedUsersClient } from "@/components/account/BlockedUsersClient";
import type { Metadata } from "next";

export const metadata: Metadata = {
  robots: "noindex",
  title: "Blocked users — Servyn",
};

async function BlockedContent() {
  const session = await requireAuth();
  if (!session) redirect("/sign-in");

  const userId = session.identity.user.id as string;
  const db = getDb();
  const blocks = await createMessagingRepository(db).findBlocksByBlocker(userId);

  const blockDtos = blocks.map((b) => ({
    id: b.id,
    blockedId: b.blockedId,
    blockedDisplayName: b.blockedDisplayName,
    blockedEmail: b.blockedEmail,
    blockedRoles: b.blockedRoles,
    createdAt: b.createdAt.toISOString(),
  }));

  return (
    <div className="mx-auto max-w-[600px]">
      <div className="mb-6">
        <Link
          href="/account/privacy"
          className="mb-4 inline-flex items-center gap-1 text-[13px] font-medium text-leaf-700 hover:text-leaf-900"
        >
          <ChevronLeft className="size-3.5" aria-hidden="true" />
          Privacy settings
        </Link>
        <h1 className="font-serif text-[1.5rem] font-semibold text-ink">Blocked users</h1>
        <p className="mt-1 text-[13.5px] text-mut">
          Blocked users cannot message you or create new bookings with you.
        </p>
      </div>

      <BlockedUsersClient initialBlocks={blockDtos} />
    </div>
  );
}

export default function BlockedUsersPage() {
  return (
    <Suspense fallback={<div className="mx-auto max-w-[600px] h-64 rounded-lg bg-surface" />}>
      <BlockedContent />
    </Suspense>
  );
}
