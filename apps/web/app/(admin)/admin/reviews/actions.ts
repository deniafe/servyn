"use server";

import { revalidatePath } from "next/cache";
import { getDb } from "@servyn/db";
import { createReviewsService } from "@servyn/domain-reviews";
import { requireAdminPermission } from "@/lib/auth";

export async function adminPublishReviewAction(reviewId: string): Promise<void> {
  const gate = await requireAdminPermission("admin.reviews.moderate");
  if (!gate.allowed) throw new Error("Admin access required.");
  const adminUserId = gate.session.identity.user.id as string;
  const db = getDb();
  await createReviewsService(db).updateModerationState({
    id: reviewId,
    newState: "published",
    adminUserId,
  });
  revalidatePath("/admin/reviews");
}

export async function adminHideReviewAction(reviewId: string): Promise<void> {
  const gate = await requireAdminPermission("admin.reviews.moderate");
  if (!gate.allowed) throw new Error("Admin access required.");
  const adminUserId = gate.session.identity.user.id as string;
  const db = getDb();
  await createReviewsService(db).updateModerationState({
    id: reviewId,
    newState: "hidden",
    adminUserId,
  });
  revalidatePath("/admin/reviews");
}
