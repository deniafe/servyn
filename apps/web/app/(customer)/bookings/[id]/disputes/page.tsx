import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { requireAuth } from "@/lib/auth";
import { getDb } from "@servyn/db";
import { asBookingId } from "@servyn/core";
import { createDisputesRepository } from "@servyn/domain-disputes";

export const metadata: Metadata = {
  title: "Dispute — Servyn",
  robots: { index: false, follow: false },
};

/**
 * U16: each booking has at most one dispute (MVP constraint), so this route
 * simply forwards to the dispute detail if one exists, otherwise back to the
 * booking page.
 */
export default async function BookingDisputesRedirectPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await requireAuth();
  const { id } = await params;

  const db = getDb();
  const repo = createDisputesRepository(db);
  const disputes = await repo.findDisputesByBookingId(asBookingId(id));

  const own = disputes.find((d) => (d.openedBy as string) === (session.identity.user.id as string));

  if (own) {
    redirect(`/disputes/${encodeURIComponent(own.id as string)}`);
  }
  redirect(`/bookings/${encodeURIComponent(id)}`);
}
