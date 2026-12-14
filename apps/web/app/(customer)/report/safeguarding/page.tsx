import "server-only";
import { redirect } from "next/navigation";
import { requireAuth } from "@/lib/auth";
import { SafeguardingReportForm } from "@/components/safety/SafeguardingReportForm";
import type { Metadata } from "next";

export const metadata: Metadata = {
  robots: "noindex",
  title: "Report a safeguarding concern — Servyn",
};

export default async function ReportSafeguardingPage({
  searchParams,
}: {
  searchParams: Promise<{ bookingId?: string }>;
}) {
  const session = await requireAuth();
  if (!session) redirect("/sign-in");

  const { bookingId } = await searchParams;

  return (
    <div className="mx-auto max-w-[600px] px-6 py-12">
      <p className="mb-2 text-[11px] font-bold uppercase tracking-[0.14em] text-leaf-700">
        Safety
      </p>
      <h1 className="mb-1 font-serif text-[1.6rem] font-semibold leading-tight text-ink">
        Report a safeguarding concern
      </h1>
      <p className="mb-6 text-[13.5px] leading-[1.6] text-mut">
        Your report will be reviewed by our safety team. If a child is at immediate risk, call{" "}
        <strong className="text-blush-d">999</strong> immediately.
      </p>

      <div className="rounded-lg border border-line bg-surface p-6 shadow-soft">
        <SafeguardingReportForm
          bookingId={bookingId}
          userEmail={session.identity.user.email}
        />
      </div>
    </div>
  );
}
