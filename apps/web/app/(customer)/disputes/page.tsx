import { Suspense } from "react";
import type { Metadata } from "next";
import { requireAuth } from "@/lib/auth";
import { getDb } from "@servyn/db";
import { asUserId } from "@servyn/core";
import { createDisputesRepository } from "@servyn/domain-disputes";
import { DisputesListClient } from "@/components/dispute/DisputesListClient";

export const metadata: Metadata = {
  title: "My disputes — Servyn",
  robots: { index: false, follow: false },
};

async function DisputesContent() {
  const session = await requireAuth();
  const db = getDb();
  const repo = createDisputesRepository(db);
  const disputes = await repo.findDisputesByCustomerId(asUserId(session.identity.user.id as string));

  return (
    <div className="mx-auto max-w-[820px] space-y-6">
      <div>
        <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-gold-600">
          My account
        </p>
        <h1 className="mt-1 font-serif text-[clamp(1.5rem,2.5vw,2rem)] font-semibold leading-tight text-ink">
          Disputes
        </h1>
        <p className="mt-1 text-[13.5px] text-ink-2">
          Disputes you have opened on completed bookings.
        </p>
      </div>
      <DisputesListClient disputes={disputes} basePath="/disputes" />
    </div>
  );
}

export default function DisputesPage() {
  return (
    <Suspense fallback={<div className="mx-auto h-64 max-w-[820px] animate-pulse rounded-lg bg-surface" />}>
      <DisputesContent />
    </Suspense>
  );
}
