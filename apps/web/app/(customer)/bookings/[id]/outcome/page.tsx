import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CheckCircle2, XCircle, Minus } from "lucide-react";
import { requireAuth } from "@/lib/auth";
import { getDb } from "@servyn/db";
import { createDisputesRepository } from "@servyn/domain-disputes";
import { computeFee } from "@servyn/domain-payments";
import { loadBookingDetail } from "@/lib/booking-data";
import { getFeeConfig } from "@/lib/fee-config";
import { OutcomeRefundBreakdown } from "@/components/dispute/OutcomeRefundBreakdown";

export const metadata: Metadata = {
  title: "Dispute outcome — Servyn",
  robots: { index: false, follow: false },
};

function pence(minor: number): string {
  return `£${(minor / 100).toFixed(2)}`;
}

async function OutcomeContent({ params }: { params: Promise<{ id: string }> }) {
  const session = await requireAuth();
  const { id } = await params;
  const userId = session.identity.user.id as string;
  const vendorId = session.identity.vendorProfile?.id as string | undefined;

  const detail = await loadBookingDetail(id, { userId, vendorId });
  if (!detail) notFound();

  const { booking, service, vendorName } = detail;
  const isCustomer = (booking.customerId as string) === userId;
  const isVendor = vendorId !== undefined && (booking.vendorId as string) === vendorId;
  if (!isCustomer && !isVendor) notFound();

  // Load dispute for this booking
  const db = getDb();
  const repo = createDisputesRepository(db);
  const disputes = await repo.findDisputesByBookingId(booking.id);
  const dispute = disputes.find(
    (d) =>
      d.state === "resolved_customer" ||
      d.state === "resolved_vendor" ||
      d.state === "closed",
  );

  if (!dispute) notFound();

  const isVendorFavour = dispute.state === "resolved_vendor";
  const isCustomerFavour = dispute.state === "resolved_customer";
  const refundMinor = dispute.refundMinor ?? 0;
  const transferMinor = dispute.transferMinor ?? 0;
  const outcome: "vendor_favour" | "customer_favour" | "partial" = isVendorFavour
    ? "vendor_favour"
    : refundMinor > 0 && transferMinor > 0
      ? "partial"
      : "customer_favour";

  // Fee disposition via the single fee engine (AD-07) — never inline math.
  const feeConfig = getFeeConfig();
  const feeBreakdown = computeFee(booking.grossPrice, feeConfig);

  return (
    <div className="mx-auto max-w-[640px] space-y-6">
      <div>
        <Link
          href={`/bookings/${encodeURIComponent(booking.id as string)}`}
          className="text-[13px] font-medium text-leaf-700 hover:underline"
        >
          ← Back to booking
        </Link>
        <div className="mt-3 flex items-center gap-3">
          {isVendorFavour ? (
            <XCircle className="size-7 text-mut" aria-hidden="true" />
          ) : isCustomerFavour ? (
            <CheckCircle2 className="size-7 text-leaf-600" aria-hidden="true" />
          ) : (
            <Minus className="size-7 text-mut" aria-hidden="true" />
          )}
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-gold-600">
              Dispute outcome
            </p>
            <h1 className="font-serif text-[1.6rem] font-semibold leading-tight text-ink">
              {isVendorFavour
                ? "Resolved — vendor's favour"
                : isCustomerFavour
                  ? "Resolved — refund issued"
                  : "Case closed"}
            </h1>
          </div>
        </div>
      </div>

      {/* Booking context */}
      <div className="rounded-lg border border-line bg-surface p-5 shadow-soft text-[13.5px] space-y-1.5">
        <p className="font-semibold text-ink">{service.title} · {vendorName}</p>
        <p className="text-mut">Ref: {booking.id as string}</p>
      </div>

      {/* Outcome card */}
      <div className={`rounded-lg border p-5 shadow-soft space-y-3 text-[13.5px] ${
        isCustomerFavour ? "border-leaf-200 bg-leaf-50" : "border-line bg-surface"
      }`}>
        <p className="font-serif text-[1.1rem] font-semibold text-ink">
          {isVendorFavour
            ? "Payment released to vendor"
            : isCustomerFavour
              ? "Refund issued to customer"
              : "Dispute closed"}
        </p>

        {isCustomerFavour && dispute.refundMinor !== null && (
          <p className="text-ink-2">
            Our review team found in the customer&apos;s favour.{" "}
            <span className="font-semibold text-ink">{pence(dispute.refundMinor)}</span> has been
            refunded to the original payment method (allow 5–10 business days).
          </p>
        )}

        {isVendorFavour && dispute.transferMinor !== null && (
          <p className="text-ink-2">
            Our review team found in the vendor&apos;s favour. The protected payment
            {dispute.transferMinor > 0 && (
              <> of <span className="font-semibold text-ink">{pence(dispute.transferMinor)}</span></>
            )}{" "}
            has been released to the vendor.
          </p>
        )}

        {dispute.state === "closed" && (
          <p className="text-ink-2">This dispute has been closed. Contact support if you have further questions.</p>
        )}

        {/* Breakdown table */}
        <div className="rounded-md border border-line bg-surface-2 p-4 space-y-2">
          <div className="flex justify-between text-ink-2">
            <span>Amount in dispute</span>
            <span>{pence(booking.grossPrice.amountMinor)}</span>
          </div>
          <div className="flex justify-between text-ink-2">
            <span>Refund to customer</span>
            <span className={isCustomerFavour ? "font-semibold text-ink" : "text-mut"}>
              {pence(refundMinor)}
            </span>
          </div>
          <div className="flex justify-between text-ink-2">
            <span>Released to vendor</span>
            <span className={isVendorFavour ? "font-semibold text-ink" : "text-mut"}>
              {pence(transferMinor)}
            </span>
          </div>
        </div>

        <OutcomeRefundBreakdown
          amountMinor={booking.grossPrice.amountMinor}
          vendorShareMinor={feeBreakdown.vendorShare.amountMinor}
          platformFeeMinor={feeBreakdown.platformFee.amountMinor}
          feeModel={feeConfig.model}
          outcome={outcome}
          refundMinor={refundMinor}
          transferMinor={transferMinor}
        />
      </div>

      <div className="flex gap-3">
        <Link
          href={`/bookings/${encodeURIComponent(booking.id as string)}`}
          className="rounded-full border border-line-2 bg-surface-2 px-5 py-2.5 text-[13.5px] font-medium text-ink-2 active:scale-[0.97]"
        >
          View booking
        </Link>
        <Link
          href="/contact"
          className="text-[13.5px] font-medium text-leaf-700 hover:underline"
        >
          Contact support →
        </Link>
      </div>
    </div>
  );
}

export default function OutcomePage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<div className="mx-auto h-64 max-w-[640px] animate-pulse rounded-lg bg-surface" />}>
      <OutcomeContent params={params} />
    </Suspense>
  );
}
