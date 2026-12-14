import "server-only";
import { Suspense } from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { Download, FileJson } from "lucide-react";
import { requireAuth } from "@/lib/auth";

export const metadata: Metadata = {
  robots: "noindex",
  title: "Download your data — Servyn",
};

async function DataExportContent() {
  await requireAuth();

  return (
    <div className="mx-auto max-w-[700px]">
      <div className="mb-8">
        <p className="mb-1 text-[11px] font-bold uppercase tracking-[0.14em] text-leaf-700">
          Account
        </p>
        <h1 className="font-serif text-[1.6rem] font-semibold text-ink">Download your data</h1>
        <p className="mt-1 text-[13.5px] text-mut">
          Get a copy of the personal information Servyn holds about you.
        </p>
      </div>

      <section className="rounded-lg border border-line bg-surface p-6 shadow-soft">
        <div className="flex items-center gap-3">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-md bg-leaf-50">
            <FileJson className="size-5 text-leaf-700" aria-hidden="true" />
          </div>
          <div>
            <h2 className="font-serif text-base font-semibold text-ink">Your data export</h2>
            <p className="text-[13px] text-mut">A single JSON file you can open or share.</p>
          </div>
        </div>
        <ul className="mt-4 list-disc space-y-1 pl-5 text-[13px] text-ink-2">
          <li>Account details, consent and notification preferences</li>
          <li>Saved addresses and saved providers</li>
          <li>Your bookings, orders and notifications</li>
          <li>Reviews and messages you have written</li>
        </ul>
        <p className="mt-3 text-[12.5px] text-mut">
          Card details are held by Stripe and are never stored by Servyn, so they are not included.
          Each download is recorded in our audit log.
        </p>
        <div className="mt-5">
          <a
            href="/api/v1/account/data-export"
            download
            className="inline-flex cursor-pointer items-center gap-2 rounded-full bg-leaf-900 px-5 py-2.5 text-[13.5px] font-semibold text-cream transition-colors hover:bg-leaf-800"
          >
            <Download className="size-4" aria-hidden="true" />
            Download my data
          </a>
        </div>
      </section>

      <p className="mt-5 text-[13px] text-mut">
        Want your account removed instead?{" "}
        <Link href="/account/delete" className="text-leaf-700 underline underline-offset-2">
          Request account deletion
        </Link>
        .
      </p>
    </div>
  );
}

export default function AccountDataExportPage() {
  return (
    <Suspense fallback={<div className="mx-auto h-72 max-w-[700px] rounded-lg bg-surface" />}>
      <DataExportContent />
    </Suspense>
  );
}
