import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { Star } from "lucide-react";
import { requireAdminPermission } from "@/lib/auth";
import { AdminForbiddenCard } from "@/components/admin/AdminForbiddenCard";
import { getDb } from "@servyn/db";
import { createReviewsRepository } from "@servyn/domain-reviews";
import type { ReviewModerationState } from "@servyn/domain-reviews";
import {
  AdminReviewsClient,
  type AdminReviewRow,
} from "@/components/admin/reviews/AdminReviewsClient";

export const metadata: Metadata = {
  title: "Review moderation — Servyn Admin",
  robots: { index: false, follow: false },
};

const VALID_STATES: Array<ReviewModerationState> = ["pending", "published", "hidden"];

async function AdminReviewsContent({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const gate = await requireAdminPermission("admin.reviews.moderate");
  if (!gate.allowed) return <AdminForbiddenCard />;

  const sp = await searchParams;
  const rawState = typeof sp["state"] === "string" ? sp["state"] : "pending";
  const activeState: ReviewModerationState = VALID_STATES.includes(
    rawState as ReviewModerationState,
  )
    ? (rawState as ReviewModerationState)
    : "pending";

  const db = getDb();
  const repo = createReviewsRepository(db);
  const reviews = await repo.findAllForModeration({ state: activeState });

  const items: AdminReviewRow[] = reviews.map((r) => ({
    id: r.id as string,
    rating: r.rating,
    body: r.body,
    moderationState: r.moderationState,
    createdAt: r.createdAt.toISOString(),
    customerName: "Customer",
    vendorName: "Vendor", // resolved from join in a future enhancement
  }));

  return (
    <div className="space-y-6">
      <div>
        <Link href="/admin" className="text-[13px] font-medium text-leaf-700 hover:underline">
          ← Back to admin console
        </Link>
        <div className="mt-3 flex items-center gap-3">
          <Star className="size-6 fill-gold-400 text-gold-400" aria-hidden />
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-gold-600">
              Admin
            </p>
            <h1 className="font-serif text-[1.6rem] font-semibold leading-tight text-ink">
              Review moderation
            </h1>
          </div>
        </div>
      </div>
      <AdminReviewsClient items={items} activeState={activeState} />
    </div>
  );
}

export default function AdminReviewsPage(props: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <Suspense fallback={<div className="h-96 rounded-lg bg-surface" />}>
      <AdminReviewsContent searchParams={props.searchParams} />
    </Suspense>
  );
}
