import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { forbidden, notFound } from "next/navigation";
import { requireAdminPermission } from "@/lib/auth";
import { eq, getDb, liveInvoices } from "@servyn/db";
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
  if (!gate.allowed) forbidden();

  const { id } = await params;
  const db = getDb();
  const repo = createDisputesRepository(db);
  const detail = await repo.findDisputeDetailForAdmin(asDisputeId(id));
  if (!detail) {
    const [inv] = await db
      .select()
      .from(liveInvoices)
      .where(eq(liveInvoices.id, id))
      .limit(1);
    if (!inv || (inv.status !== "disputed" && !inv.disputed)) {
      notFound();
    }
    return (
      <div className="mx-auto max-w-[760px] space-y-5">
        <Link href="/admin/disputes" className="text-[13px] font-medium text-leaf-700 hover:underline">
          ← Back to disputes
        </Link>
        <div className="rounded-lg border border-line bg-surface p-6 shadow-soft space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h1 className="font-serif text-xl font-semibold text-ink">{inv.title}</h1>
            <span className="rounded-full bg-blush px-2.5 py-0.5 text-[11.5px] font-bold text-blush-d">
              Disputed invoice
            </span>
          </div>
          <dl className="grid gap-3 text-[13.5px] sm:grid-cols-2">
            <div>
              <dt className="text-[12px] text-mut">Reference</dt>
              <dd className="font-medium text-ink">{inv.refId}</dd>
            </div>
            <div>
              <dt className="text-[12px] text-mut">Amount</dt>
              <dd className="font-serif font-semibold text-ink">£{(inv.totalMinor / 100).toFixed(2)}</dd>
            </div>
            <div>
              <dt className="text-[12px] text-mut">Customer</dt>
              <dd className="text-ink-2">{inv.customerName}</dd>
            </div>
            <div>
              <dt className="text-[12px] text-mut">Provider</dt>
              <dd className="text-ink-2">{inv.providerName}</dd>
            </div>
          </dl>
          {inv.disputeReason && (
            <div className="rounded-md bg-surface-2 p-3 text-[13px] text-ink-2">
              <strong className="text-ink">Dispute reason:</strong> {inv.disputeReason}
            </div>
          )}
          <div className="pt-2">
            <Link
              href="/admin/payments"
              className="inline-flex rounded-full bg-leaf-800 px-4 py-2 text-[13px] font-semibold text-cream hover:bg-leaf-700"
            >
              Manage payout in Payments →
            </Link>
          </div>
        </div>
      </div>
    );
  }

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
