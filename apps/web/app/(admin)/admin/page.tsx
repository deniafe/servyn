import { Suspense } from "react";
import Link from "next/link";
import { AdminConsoleClient } from "@/components/demo/AdminConsoleClient";
import { requireRole } from "@/lib/auth";

async function AdminConsoleContent() {
  const gate = await requireRole("admin", { requireMfa: true, returnTo: "/admin" });
  if (!gate.allowed) return null;

  return (
    <div className="space-y-4">
      {/* U16: link to the real dispute console */}
      <div className="rounded-lg border border-gold-300 bg-gold-50 px-4 py-3 text-[13.5px] text-ink-2">
        <span className="font-semibold text-ink">New: </span>
        <Link href="/admin/disputes" className="font-medium text-leaf-700 underline hover:text-leaf-900">
          Dispute &amp; complaint console →
        </Link>
        <span className="ml-2 text-mut">(U16 — live dispute resolution)</span>
      </div>
      <AdminConsoleClient adminEmail={gate.session.identity.user.email} />
    </div>
  );
}

export default function AdminConsolePage() {
  return (
    <Suspense fallback={<div className="h-48 rounded-lg bg-surface" />}>
      <AdminConsoleContent />
    </Suspense>
  );
}
