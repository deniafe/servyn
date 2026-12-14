import { Suspense } from "react";
import type { Metadata } from "next";
import { MessagesWorkspace } from "@/components/demo/MessagesWorkspace";
import { requireRole } from "@/lib/auth";

export const metadata: Metadata = {
  robots: { index: false, follow: false },
  title: "Messages — Servyn Seller",
};

async function SellerMessagesContent() {
  const gate = await requireRole("seller", { returnTo: "/seller/messages" });
  if (!gate.allowed) return null;

  const displayName =
    gate.session.identity.vendorProfile?.businessName ??
    gate.session.identity.customerProfile?.displayName ??
    "Seller";
  return <MessagesWorkspace customerName={displayName} />;
}

export default function SellerMessagesPage() {
  return (
    <Suspense fallback={<div className="h-96 rounded-lg bg-surface" />}>
      <SellerMessagesContent />
    </Suspense>
  );
}
