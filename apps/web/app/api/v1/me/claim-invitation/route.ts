import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@servyn/db";
import { createIdentityRepository } from "@servyn/domain-identity";
import { getCurrentIdentity } from "@/lib/auth";
import { createApiLogger } from "@/lib/api-guard";
import { verifyInviteToken } from "@/lib/invite-token";

const BodySchema = z.object({
  inviteToken: z.string().trim().min(1).optional(),
});

const logger = createApiLogger("api.me.claim-invitation");

export async function POST(request: Request): Promise<NextResponse> {
  const current = await getCurrentIdentity();
  if (!current) {
    return NextResponse.json(
      { ok: false, error: { code: "UNAUTHORIZED", message: "Sign in required" } },
      { status: 401 },
    );
  }

  const body: unknown = await request.json().catch(() => ({}));
  const parsed = BodySchema.safeParse(body);
  const cookieStore = await cookies();
  const token =
    (parsed.success ? parsed.data.inviteToken : undefined) ??
    cookieStore.get("sv_vendor_invite")?.value?.trim();

  if (!token) {
    return NextResponse.json({ ok: true, claimed: false });
  }

  const secret = process.env["INVITE_TOKEN_SECRET"];
  if (!secret) {
    return NextResponse.json({ ok: true, claimed: false });
  }

  const verified = await verifyInviteToken(token, secret);
  if (!verified.ok) {
    return NextResponse.json({ ok: true, claimed: false });
  }

  try {
    const repo = createIdentityRepository(getDb());
    const invitation = await repo.findVendorInvitationByToken(token);
    if (!invitation) {
      return NextResponse.json({ ok: true, claimed: false, status: null });
    }

    if (invitation.status === "pending") {
      const claimed = await repo.markVendorInvitationClaimed(invitation.id);
      if (claimed) {
        logger.info("vendor_invitation_claimed_on_signup", {
          invitationId: invitation.id,
          userId: current.identity.user.id,
        });
      }
      return NextResponse.json({
        ok: true,
        claimed,
        status: claimed ? "claimed" : invitation.status,
      });
    }

    return NextResponse.json({ ok: true, claimed: false, status: invitation.status });
  } catch (err) {
    logger.warn("vendor_invitation_claim_error", {
      userId: current.identity.user.id,
      error: err instanceof Error ? err.message : String(err),
    });
    return NextResponse.json({ ok: true, claimed: false });
  }
}
