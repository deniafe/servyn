import "server-only";
import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { appErrorResponse, enforceRateLimit } from "@/lib/api-guard";
import { getDb } from "@servyn/db";
import { createNotificationsRepository } from "@servyn/domain-notifications";
import { asUserId } from "@servyn/core";

/** PATCH /api/v1/notifications/read-all — mark all in-app notifications read. */
export async function PATCH(): Promise<NextResponse> {
  const session = await requireAuth();
  const rateLimited = await enforceRateLimit("api", session.identity.user.id as string);
  if (rateLimited) return rateLimited;

  try {
    const db = getDb();
    const repo = createNotificationsRepository(db);
    await repo.markAllReadForUser(asUserId(session.identity.user.id as string));
    return NextResponse.json({ ok: true });
  } catch (err) {
    return appErrorResponse(err);
  }
}
