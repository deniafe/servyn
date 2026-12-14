import "server-only";
import { type NextRequest, NextResponse } from "next/server";
import { z } from "zod/v4";
import { getDb, vendorInvitations, auditLog } from "@servyn/db";
import { createLogger } from "@servyn/observability";
import { requireAdminApi } from "@/lib/admin-auth";
import { generateInviteToken } from "@/lib/invite-token";
import { resolveSiteUrl } from "@/lib/seo/metadata";
import { newUlid } from "@servyn/core";

const logger = createLogger({ service: "web", module: "api.admin.invitations" });

const INVITE_EXPIRY_DAYS = 30;

const PostBodySchema = z.object({
  note: z.string().max(500).optional(),
});

/**
 * POST /api/v1/admin/invitations
 * Generates a signed HMAC-SHA256 vendor invitation token (AD-48).
 * Token format: base64url(json_payload).base64url(hmac_signature)
 */
export async function POST(req: NextRequest): Promise<NextResponse> {
  const gate = await requireAdminApi("admin.recruitment.manage");
  if (!gate.ok) return gate.response;
  const { session } = gate;

  const parsed = PostBodySchema.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: { code: "BAD_REQUEST", message: "Invalid request body" } },
      { status: 400 },
    );
  }

  const secret = process.env["INVITE_TOKEN_SECRET"];
  if (!secret) {
    logger.error("INVITE_TOKEN_SECRET env var not set");
    return NextResponse.json(
      { ok: false, error: { code: "INTERNAL_ERROR", message: "Invitation system not configured" } },
      { status: 500 },
    );
  }

  const actorId = session.identity.user.id;
  const id = newUlid();
  const now = Date.now();
  const expiresAt = now + INVITE_EXPIRY_DAYS * 24 * 60 * 60 * 1000;

  const payload = {
    intent: "vendor" as const,
    invitationId: id,
    adminId: actorId,
    createdAt: now,
    expiresAt,
  };

  try {
    const token = await generateInviteToken(payload, secret);
    const requestOrigin = req.nextUrl?.origin ?? new URL(req.url).origin;
    const siteUrl = resolveSiteUrl(requestOrigin);
    const url = `${siteUrl}/sign-up?intent=vendor&invite=${encodeURIComponent(token)}`;

    const db = getDb();

    await db.transaction(async (tx) => {
      await tx.insert(vendorInvitations).values({
        id,
        token,
        note: parsed.data.note ?? null,
        adminId: actorId,
        status: "pending",
        claimedVendorId: null,
        expiresAt: new Date(expiresAt),
        createdAt: new Date(now),
      });

      await tx.insert(auditLog).values({
        id: newUlid(),
        actorId,
        action: "invitation.create",
        resourceType: "vendor_invitation",
        resourceId: id,
        metadata: { note: parsed.data.note ?? null, expiresAt: new Date(expiresAt).toISOString() },
        at: now,
      });
    });

    logger.info("invitation.created", { invitationId: id, adminId: actorId });

    return NextResponse.json({
      ok: true,
      data: {
        id,
        token,
        url,
        expiresAt: new Date(expiresAt).toISOString(),
        note: parsed.data.note ?? null,
      },
    });
  } catch (err) {
    logger.error("POST /api/v1/admin/invitations failed", {
      err: err instanceof Error ? err.message : String(err),
    });
    return NextResponse.json(
      { ok: false, error: { code: "INTERNAL_ERROR", message: "Failed to create invitation" } },
      { status: 500 },
    );
  }
}
