import "server-only";
import { Suspense } from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { getDb } from "@servyn/db";
import { createGdprRepository } from "@servyn/domain-gdpr";
import { DeleteAccountClient } from "@/components/account/DeleteAccountClient";
import { requireAuth } from "@/lib/auth";

export const metadata: Metadata = {
  robots: "noindex",
  title: "Delete your account — Servyn",
};

async function DeleteContent() {
  const session = await requireAuth();
  const userId = session.identity.user.id as string;
  const repo = createGdprRepository(getDb());
  const [blockers, existing] = await Promise.all([
    repo.findDeletionBlockers(userId),
    repo.findOpenErasureRequest(userId),
  ]);

  return (
    <div className="mx-auto max-w-[700px]">
      <div className="mb-8">
        <p className="mb-1 text-[11px] font-bold uppercase tracking-[0.14em] text-leaf-700">
          Account
        </p>
        <h1 className="font-serif text-[1.6rem] font-semibold text-ink">Delete your account</h1>
        <p className="mt-1 text-[13.5px] text-mut">
          Ask us to erase your personal data. Our team reviews every request.
        </p>
      </div>

      <DeleteAccountClient
        blockers={blockers.map((b) => ({ code: b.code, message: b.message }))}
        existingRequestedAt={existing ? existing.createdAt.toISOString() : null}
      />

      <p className="mt-5 text-[13px] text-mut">
        You can{" "}
        <Link href="/account/data-export" className="text-leaf-700 underline underline-offset-2">
          download a copy of your data
        </Link>{" "}
        first. Some records, such as payment and tax records, must be kept for the period the law
        requires.
      </p>
    </div>
  );
}

export default function AccountDeletePage() {
  return (
    <Suspense fallback={<div className="mx-auto h-72 max-w-[700px] rounded-lg bg-surface" />}>
      <DeleteContent />
    </Suspense>
  );
}
