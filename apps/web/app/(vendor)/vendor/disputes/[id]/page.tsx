import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { loadVendorDisputeDetail } from "@/lib/dispute-data";
import { VendorDisputeDetailClient } from "@/components/dispute/VendorDisputeDetailClient";

export const metadata: Metadata = {
  title: "Dispute details — Servyn Vendor",
  robots: { index: false, follow: false },
};

async function VendorDisputeDetailContent({ params }: { params: Promise<{ id: string }> }) {
  const gate = await requireRole("vendor", { requireMfa: true, returnTo: "/vendor/disputes" });
  if (!gate.allowed) redirect("/sign-in");

  const { id } = await params;
  const vendorId = gate.session.identity.vendorProfile?.id as string;
  const detail = await loadVendorDisputeDetail(id, vendorId);
  if (!detail) notFound();

  return (
    <VendorDisputeDetailClient
      dispute={detail.dispute}
      evidence={detail.evidence}
    />
  );
}

export default function VendorDisputeDetailPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<div className="mx-auto h-96 max-w-[700px] animate-pulse rounded-lg bg-surface" />}>
      <VendorDisputeDetailContent params={params} />
    </Suspense>
  );
}
