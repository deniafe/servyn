import "server-only";
import { type NextRequest, NextResponse } from "next/server";
import { currentUser } from "@clerk/nextjs/server";
import { z } from "zod/v4";
import { getDb, auditLog } from "@servyn/db";
import { newUlid } from "@servyn/core";
import { isGmailAddress } from "@servyn/shared";
import { createIdentityRepository } from "@servyn/domain-identity";
import { createLogger } from "@servyn/observability";
import { getCurrentIdentity } from "@/lib/auth";

const logger = createLogger({ service: "web", module: "api.admin-invitations.accept" });

const AcceptSchema = z.object({
  token: z.string().trim().min(1),
});

function hasVerifiedGoogleAccountForEmail(
  clerkUser: Awaited<ReturnType<typeof currentUser>>,
  invitedEmail: string,
): boolean {
  if (!clerkUser) return false;
  const target = invitedEmail.trim().toLowerCase();
  return clerkUser.externalAccounts.some((acc) => {
    const provider = acc.provider.toLowerCase();
    const isGoogle = provider === "oauth_google" || provider === "google";
    const isVerified = acc.verification?.status === "verified";
    return isGoogle && isVerified && acc.emailAddress.trim().toLowerCase() === target;
  });
}

export async function POST(req: NextRequest): Promise<NextResponse> {
  const current = await getCurrentIdentity();
  if (!current) {
    return NextResponse.json(
      { ok: false, error: { code: "UNAUTHORIZED", message: "Sign in with Google to accept this invitation." } },
      { status: 401 },
    );
  }

  if (current.identity.user.status !== "active") {
    return NextResponse.json(
      { ok: false, error: { code: "FORBIDDEN", message: "Your account is not active." } },
      { status: 403 },
    );
  }

  const parsed = AcceptSchema.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: { code: "BAD_REQUEST", message: "Invitation token is required." } },
      { status: 400 },
    );
  }

  const db = getDb();
  const repo = createIdentityRepository(db);

  try {
    const invitation = await repo.findAdminInvitationByToken(parsed.data.token);
    if (!invitation) {
      return NextResponse.json(
        { ok: false, error: { code: "NOT_FOUND", message: "Invitation not found." } },
        { status: 404 },
      );
    }

    if (invitation.status !== "pending") {
      return NextResponse.json(
        { ok: false, error: { code: "INVITATION_UNAVAILABLE", message: `This invitation has already been ${invitation.status}.` } },
        { status: 400 },
      );
    }

    if (invitation.expiresAt.getTime() <= Date.now()) {
      return NextResponse.json(
        { ok: false, error: { code: "INVITATION_EXPIRED", message: "This invitation has expired." } },
        { status: 400 },
      );
    }

    if (!isGmailAddress(invitation.email)) {
      return NextResponse.json(
        { ok: false, error: { code: "GMAIL_REQUIRED", message: "Admin invitations require a Gmail address." } },
        { status: 403 },
      );
    }

    const clerkUser = await currentUser();
    if (!hasVerifiedGoogleAccountForEmail(clerkUser, invitation.email)) {
      return NextResponse.json(
        {
          ok: false,
          error: {
            code: "GMAIL_OAUTH_REQUIRED",
            message: `You must sign in with Google using ${invitation.email} (email & password sign-in is not permitted).`,
          },
        },
        { status: 403 },
      );
    }

    const mergedRoles = await repo.acceptAdminInvitation({
      invitationId: invitation.id,
      userId: current.identity.user.id,
      adminRoles: invitation.adminRoles,
    });

    if (!mergedRoles) {
      return NextResponse.json(
        { ok: false, error: { code: "INVITATION_UNAVAILABLE", message: "Invitation is no longer valid." } },
        { status: 400 },
      );
    }

    await db.insert(auditLog).values({
      id: newUlid(),
      actorId: current.identity.user.id,
      action: "admin.invite_accepted",
      resourceType: "user",
      resourceId: current.identity.user.id,
      metadata: {
        invitationId: invitation.id,
        email: invitation.email,
        grantedRoles: invitation.adminRoles,
        adminRoles: mergedRoles,
      },
      at: Date.now(),
    });

    return NextResponse.json({
      ok: true,
      data: { adminRoles: mergedRoles },
    });
  } catch (err) {
    logger.error("POST /api/v1/admin-invitations/accept failed", {
      err: err instanceof Error ? err.message : String(err),
    });
    return NextResponse.json(
      { ok: false, error: { code: "INTERNAL_ERROR", message: "Could not accept admin invitation" } },
      { status: 500 },
    );
  }
}
