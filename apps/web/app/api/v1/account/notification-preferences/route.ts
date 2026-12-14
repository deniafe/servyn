import "server-only";
import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { appErrorResponse, enforceRateLimit } from "@/lib/api-guard";
import { getDb } from "@servyn/db";
import { createIdentityRepository } from "@servyn/domain-identity";
import { asUserId } from "@servyn/core";
import {
  NotificationPreferencesSchema,
  NotificationPreferencesPatchSchema,
} from "@servyn/shared";

/** GET /api/v1/account/notification-preferences — read the signed-in user's prefs. */
export async function GET(): Promise<NextResponse> {
  const session = await requireAuth();
  const rateLimited = await enforceRateLimit("api", session.identity.user.id as string);
  if (rateLimited) return rateLimited;

  try {
    const db = getDb();
    const repo = createIdentityRepository(db);
    const user = await repo.findUserById(asUserId(session.identity.user.id as string));
    const prefs = NotificationPreferencesSchema.parse(user?.notificationPreferences ?? {});
    return NextResponse.json({ ok: true, data: { preferences: prefs } });
  } catch (err) {
    return appErrorResponse(err);
  }
}

/** PATCH /api/v1/account/notification-preferences — merge-update prefs. */
export async function PATCH(req: Request): Promise<NextResponse> {
  const session = await requireAuth();
  if (session.impersonatedBy) {
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: "IMPERSONATION_READ_ONLY",
          message: "This action is disabled during read-only impersonation.",
        },
      },
      { status: 403 },
    );
  }
  const rateLimited = await enforceRateLimit("api", session.identity.user.id as string);
  if (rateLimited) return rateLimited;

  try {
    const body: unknown = await req.json();
    const parsed = NotificationPreferencesPatchSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          ok: false,
          error: {
            code: "VALIDATION_ERROR",
            message: parsed.error.issues.map((i) => i.message).join(", "),
          },
        },
        { status: 400 },
      );
    }

    const db = getDb();
    const repo = createIdentityRepository(db);
    const userId = asUserId(session.identity.user.id as string);
    const user = await repo.findUserById(userId);
    const existing = NotificationPreferencesSchema.parse(user?.notificationPreferences ?? {});

    // Merge: top-level channel booleans + deep merge of overrides.
    const patch = parsed.data;
    const merged = {
      email: patch.email !== undefined ? patch.email : existing.email,
      sms: patch.sms !== undefined ? patch.sms : existing.sms,
      push: patch.push !== undefined ? patch.push : existing.push,
      overrides: {
        ...existing.overrides,
        ...(patch.overrides ?? {}),
      },
    };

    await repo.updateUserNotificationPreferences(userId, merged);
    return NextResponse.json({ ok: true, data: { preferences: merged } });
  } catch (err) {
    return appErrorResponse(err);
  }
}
