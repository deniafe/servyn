import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireAdminPermission } from "@/lib/auth";
import { AdminForbiddenCard } from "@/components/admin/AdminForbiddenCard";
import { getDb } from "@servyn/db";
import { asDisputeId } from "@servyn/core";
import { createDisputesRepository } from "@servyn/domain-disputes";
import { createBookingRepository } from "@servyn/domain-booking";
import { AdminDisputeDetailClient } from "@/components/admin/disputes/AdminDisputeDetailClient";

export const metadata: Metadata = {
  title: "Dispute case — Servyn Admin",
  robots: { index: false, follow: false },
};

async function AdminDisputeDetailContent({ params }: { params: Promise<{ id: string }> }) {
  const gate = await requireAdminPermission("admin.disputes.resolve");
  if (!gate.allowed) return <AdminForbiddenCard />;

  const { id } = await params;
  const db = getDb();
  const repo = createDisputesRepository(db);
  const detail = await repo.findDisputeDetailForAdmin(asDisputeId(id));
  if (!detail) notFound();

  const bookingRepo = createBookingRepository(db);
  const events = await bookingRepo.findBookingEventsByBookingId(detail.bookingId);

  return (
    <AdminDisputeDetailClient
      id={detail.id as string}
      bookingId={detail.bookingId as string}
      reason={detail.reason}
      description={detail.description}
      state={detail.state}
      openedAt={detail.openedAt.toISOString()}
      resolvedAt={detail.resolvedAt?.toISOString() ?? null}
      reasonCode={detail.reasonCode}
      adminNote={detail.adminNote}
      refundMinor={detail.refundMinor}
      transferMinor={detail.transferMinor}
      serviceTitle={detail.serviceTitle}
      vendorName={detail.vendorName}
      customerName={detail.customerName}
      amountMinor={detail.amountMinor}
      scheduledAt={detail.scheduledAt.toISOString()}
      payment={detail.payment}
      vendorStripeAccountId={detail.vendorStripeAccountId}
      evidence={detail.evidenceList.map((e) => ({
        id: e.id as string,
        kind: e.kind,
        body: e.body,
        objectKey: e.objectKey,
        submittedBy: e.submittedBy as string,
        createdAt: e.createdAt.toISOString(),
      }))}
      bookingEvents={events.map((e) => ({
        id: e.id as string,
        status: e.status,
        actorId: e.actorId as string,
        at: e.at,
        reason: e.metadata?.reason ?? null,
      }))}
    />
  );
}

export default function AdminDisputeDetailPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<div className="mx-auto h-96 max-w-[820px] animate-pulse rounded-lg bg-surface" />}>
      <AdminDisputeDetailContent params={params} />
    </Suspense>
  );
}
