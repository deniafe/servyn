import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireAuth } from "@/lib/auth";
import { loadCustomerDisputeDetail } from "@/lib/dispute-data";
import { getFeeConfig } from "@/lib/fee-config";
import { computeFee } from "@servyn/domain-payments";
import { money } from "@servyn/core";
import { CustomerDisputeDetailClient } from "@/components/dispute/CustomerDisputeDetailClient";

export const metadata: Metadata = {
  title: "Dispute details — Servyn",
  robots: { index: false, follow: false },
};

async function DisputeDetailContent({ params }: { params: Promise<{ id: string }> }) {
  const session = await requireAuth();
  const { id } = await params;
  const detail = await loadCustomerDisputeDetail(id, session.identity.user.id as string);
  if (!detail) notFound();

  const feeConfig = getFeeConfig();
  // Fee disposition via the single fee engine (AD-07) — never inline math.
  const feeBreakdown = computeFee(money(detail.dispute.amountMinor), feeConfig);

  return (
    <CustomerDisputeDetailClient
      dispute={detail.dispute}
      evidence={detail.evidence}
      feeModel={feeConfig.model}
      vendorShareMinor={feeBreakdown.vendorShare.amountMinor}
      platformFeeMinor={feeBreakdown.platformFee.amountMinor}
    />
  );
}

export default function DisputeDetailPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<div className="mx-auto h-96 max-w-[700px] animate-pulse rounded-lg bg-surface" />}>
      <DisputeDetailContent params={params} />
    </Suspense>
  );
}
