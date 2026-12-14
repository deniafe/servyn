import { Suspense } from "react";
import { ReportForm } from "@/components/safety/ReportForm";
import { getCurrentIdentity } from "@/lib/auth";
import type { Metadata } from "next";

export const metadata: Metadata = {
  robots: "noindex",
  title: "Report a concern — Servyn",
};

async function ReportContent({
  kind,
  id,
  returnUrl,
}: {
  kind: string | undefined;
  id: string | undefined;
  returnUrl: string | undefined;
}) {
  const session = await getCurrentIdentity();
  const isSignedIn = session !== null;

  return (
    <div className="mx-auto max-w-[600px] px-6 py-12">
      <p className="mb-2 text-[11px] font-bold uppercase tracking-[0.14em] text-leaf-700">
        Safety
      </p>
      <h1 className="mb-1 font-serif text-[1.6rem] font-semibold leading-tight text-ink">
        Report a concern
      </h1>
      <p className="mb-6 text-[13.5px] leading-[1.6] text-mut">
        Our team reviews all reports within 48 hours. For emergencies, call{" "}
        <strong className="text-blush-d">999</strong>.
      </p>

      <div className="rounded-lg border border-line bg-surface p-6 shadow-soft">
        <ReportForm
          isSignedIn={isSignedIn}
          kind={kind}
          subjectId={id}
          returnUrl={returnUrl}
        />
      </div>
    </div>
  );
}

export default function ReportPage({
  searchParams,
}: {
  searchParams: Promise<{ kind?: string; id?: string; returnUrl?: string }>;
}) {
  return (
    <Suspense fallback={<div className="mx-auto max-w-[600px] px-6 py-12 h-96 rounded-lg bg-surface" />}>
      <AsyncReportContent searchParams={searchParams} />
    </Suspense>
  );
}

async function AsyncReportContent({
  searchParams,
}: {
  searchParams: Promise<{ kind?: string; id?: string; returnUrl?: string }>;
}) {
  const { kind, id, returnUrl } = await searchParams;
  return <ReportContent kind={kind} id={id} returnUrl={returnUrl} />;
}
