import "server-only";
import { randomBytes } from "node:crypto";
import { type NextRequest, NextResponse } from "next/server";
import { z } from "zod/v4";
import { getDb } from "@servyn/db";
import { newUlid } from "@servyn/core";
import {
  ADMIN_ROLE_META,
  AdminRoleSchema,
  isGmailAddress,
} from "@servyn/shared";
import { createAdminRepository } from "@servyn/domain-admin";
import { createIdentityRepository } from "@servyn/domain-identity";
import { createNotificationsRepository } from "@servyn/domain-notifications";
import { createLogger } from "@servyn/observability";
import { requireAdminApi } from "@/lib/admin-auth";
import { sendEmail } from "@/lib/email";
import { SITE_URL } from "@/lib/seo/metadata";

const logger = createLogger({ service: "web", module: "api.admin.admin-invitations" });

const INVITE_TTL_MS = 7 * 24 * 60 * 60 * 1000;

const CreateInviteSchema = z.object({
  email: z.string().trim().email(),
  adminRoles: z.array(AdminRoleSchema).min(1).max(5),
});

export async function GET(): Promise<NextResponse> {
  const gate = await requireAdminApi("admin.admins.manage");
  if (!gate.ok) return gate.response;

  try {
    const repo = createAdminRepository(getDb());
    const items = await repo.listAdminInvitations(50);
    const siteUrl = process.env["NEXT_PUBLIC_APP_URL"]?.trim() || SITE_URL;
    return NextResponse.json({
      ok: true,
      data: {
        invitations: items.map((inv) => ({
          id: inv.id,
          email: inv.email,
          adminRoles: inv.adminRoles,
          invitedByEmail: inv.invitedByEmail,
          status: inv.status,
          url: `${siteUrl}/admin-invite/${encodeURIComponent(inv.token)}`,
          acceptedAt: inv.acceptedAt ? inv.acceptedAt.toISOString() : null,
          expiresAt: inv.expiresAt.toISOString(),
          createdAt: inv.createdAt.toISOString(),
        })),
      },
    });
  } catch (err) {
    logger.error("GET /api/v1/admin/admin-invitations failed", {
      err: err instanceof Error ? err.message : String(err),
    });
    return NextResponse.json(
      { ok: false, error: { code: "INTERNAL_ERROR", message: "Failed to load admin invitations" } },
      { status: 500 },
    );
  }
}

export async function POST(req: NextRequest): Promise<NextResponse> {
  const gate = await requireAdminApi("admin.admins.manage");
  if (!gate.ok) return gate.response;
  const { session } = gate;

  const parsed = CreateInviteSchema.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: { code: "BAD_REQUEST", message: "Valid email and at least one role are required." } },
      { status: 400 },
    );
  }

  const email = parsed.data.email.trim().toLowerCase();
  if (!isGmailAddress(email)) {
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: "GMAIL_REQUIRED",
          message: "Admin invitations can only be sent to a Gmail address (@gmail.com or @googlemail.com).",
        },
      },
      { status: 400 },
    );
  }

  const adminRoles = Array.from(new Set(parsed.data.adminRoles));
  const db = getDb();
  const adminRepo = createAdminRepository(db);
  const identityRepo = createIdentityRepository(db);
  const id = newUlid();
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + INVITE_TTL_MS);
  const siteUrl = process.env["NEXT_PUBLIC_APP_URL"]?.trim() || SITE_URL;
  const invitePath = `/admin-invite/${encodeURIComponent(token)}`;
  const url = `${siteUrl}${invitePath}`;

  try {
    await adminRepo.createAdminInvitation({
      id,
      token,
      email,
      adminRoles,
      invitedBy: session.identity.user.id,
      expiresAt,
    });

    const roleLabels = adminRoles.map((r) => ADMIN_ROLE_META[r].label).join(", ");
    const emailSent = await sendEmail({
      to: email,
      subject: "You have been invited to join Servyn Admin",
      text: [
        "Hello,",
        "",
        `You have been invited to join the Servyn Admin console with the following role(s): ${roleLabels}.`,
        "",
        "To accept this invitation, sign in with your Google (Gmail) account using the link below (email & password sign-in is not accepted for admin invitations):",
        url,
        "",
        `This invitation expires on ${expiresAt.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/London" })}.`,
        "",
        "— SERVYN LTD",
      ].join("\n"),
    }).catch(() => false);

    let inAppSent = false;
    const existingUser = await identityRepo.findUserByEmail(email).catch(() => null);
    if (existingUser && existingUser.status === "active") {
      await createNotificationsRepository(db)
        .insertNotification({
          userId: existingUser.id,
          channel: "in_app",
          type: "admin.invitation",
          payload: {
            title: "Admin invitation received",
            body: `You were invited as ${roleLabels}. Click to accept using your Google account.`,
            url: invitePath,
          },
        })
        .then(() => {
          inAppSent = true;
        })
        .catch(() => {});
    }

    return NextResponse.json({
      ok: true,
      data: {
        id,
        email,
        adminRoles,
        url,
        status: "pending" as const,
        expiresAt: expiresAt.toISOString(),
        emailSent,
        inAppSent,
      },
    });
  } catch (err) {
    logger.error("POST /api/v1/admin/admin-invitations failed", {
      err: err instanceof Error ? err.message : String(err),
    });
    return NextResponse.json(
      { ok: false, error: { code: "INTERNAL_ERROR", message: "Failed to create admin invitation" } },
      { status: 500 },
    );
  }
}
