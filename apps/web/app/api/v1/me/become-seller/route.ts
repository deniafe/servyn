import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import { asUserId, newUlid } from "@servyn/core";
import { getDb, auditLog } from "@servyn/db";
import {
  BecomeSellerInputSchema,
  becomeSeller,
  createIdentityRepository,
  resolveRoles,
} from "@servyn/domain-identity";
import { createAdminRepository } from "@servyn/domain-admin";
import { ACTIVE_ROLE_COOKIE, getCurrentIdentity } from "@/lib/auth";
import { createApiLogger, enforceRateLimit } from "@/lib/api-guard";
import { getFeeConfigFromDb } from "@/lib/fee-config";
import { verifyInviteToken } from "@/lib/invite-token";
import { z } from "zod/v4";

const logger = createApiLogger("api.me.become-seller");

// Extended input schema to allow an optional inviteToken for invite_only mode (AD-49)
const ExtendedBecomeSellerInputSchema = BecomeSellerInputSchema.and(
  z.object({
    inviteToken: z.string().optional(),
  }),
);

export async function POST(request: NextRequest): Promise<NextResponse> {
  const current = await getCurrentIdentity();
  if (!current) {
    return NextResponse.json(
      { ok: false, error: { code: "UNAUTHORIZED", message: "Sign in required" } },
      { status: 401 },
    );
  }
  if (current.identity.user.status !== "active") {
    return NextResponse.json(
      { ok: false, error: { code: "FORBIDDEN", message: "Account is not active" } },
      { status: 403 },
    );
  }

  const rateLimited = await enforceRateLimit("auth", current.identity.user.id);
  if (rateLimited) return rateLimited;

  const body: unknown = await request.json().catch(() => ({}));
  const parsed = ExtendedBecomeSellerInputSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: { code: "VALIDATION_ERROR", message: "Invalid seller details" } },
      { status: 400 },
    );
  }

  const db = getDb();
  const repo = createIdentityRepository(db);
  const fallbackName =
    parsed.data.businessName ?? current.identity.customerProfile?.displayName ?? "Servyn Seller";

  // ── Check sellerOnboardingMode gate (AD-49) — fail closed ────────────────
  let mode: "open" | "invite_only" | "approval_only";
  try {
    const adminRepo = createAdminRepository(db);
    const feeConfigData = await getFeeConfigFromDb(adminRepo);
    mode = feeConfigData.sellerOnboardingMode;
  } catch (err) {
    logger.error("seller_onboarding_mode_check_failed", {
      error: err instanceof Error ? err.message : String(err),
    });
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: "SERVICE_UNAVAILABLE",
          message: "Unable to verify onboarding settings. Please try again shortly.",
        },
      },
      { status: 503 },
    );
  }

  let matchedInvitationId: string | null = null;

  if (mode === "approval_only") {
    await repo
      .createSellerApprovalRequest(current.identity.user.id, fallbackName)
      .catch((err) => {
        logger.warn("seller_approval_request_insert_failed", {
          userId: current.identity.user.id,
          error: err instanceof Error ? err.message : String(err),
        });
      });

    return NextResponse.json(
      {
        ok: false,
        error: {
          code: "SELLER_ONBOARDING_RESTRICTED",
          message:
            "Seller sign-up currently requires admin approval. Your request has been queued for review.",
        },
      },
      { status: 403 },
    );
  }

  if (mode === "invite_only") {
    const inviteToken = parsed.data.inviteToken?.trim();
    if (!inviteToken) {
      return NextResponse.json(
        {
          ok: false,
          error: {
            code: "SELLER_ONBOARDING_RESTRICTED",
            message:
              "Seller sign-up currently requires an invitation. Please use your invitation link.",
          },
        },
        { status: 403 },
      );
    }

    const secret = process.env["INVITE_TOKEN_SECRET"];
    if (!secret) {
      logger.error("INVITE_TOKEN_SECRET not set while sellerOnboardingMode is invite_only");
      return NextResponse.json(
        {
          ok: false,
          error: {
            code: "INTERNAL_ERROR",
            message: "Invitation verification is not configured.",
          },
        },
        { status: 500 },
      );
    }

    const verified = await verifyInviteToken(inviteToken, secret);
    if (!verified.ok) {
      return NextResponse.json(
        {
          ok: false,
          error: {
            code: "SELLER_ONBOARDING_RESTRICTED",
            message: "Invitation token is invalid or has expired.",
          },
        },
        { status: 403 },
      );
    }

    const invitation = await repo.findVendorInvitationByToken(inviteToken);
    if (
      !invitation ||
      invitation.status !== "pending" ||
      invitation.expiresAt.getTime() <= Date.now()
    ) {
      return NextResponse.json(
        {
          ok: false,
          error: {
            code: "SELLER_ONBOARDING_RESTRICTED",
            message: "Invitation has already been used, revoked, or expired.",
          },
        },
        { status: 403 },
      );
    }

    matchedInvitationId = invitation.id;
  }

  try {
    const vendorProfile = await becomeSeller(repo, asUserId(current.identity.user.id), {
      businessName: fallbackName,
      description: parsed.data.description ?? null,
    });

    if (matchedInvitationId) {
      await repo
        .claimVendorInvitation(matchedInvitationId, vendorProfile.id as string)
        .catch((err) => {
          logger.warn("seller_invitation_claim_failed", {
            invitationId: matchedInvitationId,
            error: err instanceof Error ? err.message : String(err),
          });
        });
    }
    const roles = resolveRoles(
      current.identity.user,
      current.identity.customerProfile,
      vendorProfile,
    );

    const cookieStore = await cookies();
    cookieStore.set(ACTIVE_ROLE_COOKIE, "seller", {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      secure: process.env.NODE_ENV === "production",
    });

    // Audit log the seller activation
    await db.insert(auditLog).values({
      id: newUlid(),
      actorId: current.identity.user.id,
      action: "seller.activated",
      resourceType: "vendor_profile",
      resourceId: vendorProfile.id,
      metadata: { businessName: fallbackName },
      at: Date.now(),
    }).catch(() => {}); // non-fatal

    logger.info("seller_storefront_activated", { userId: current.identity.user.id });

    return NextResponse.json({
      ok: true,
      vendorProfile,
      roles,
    });
  } catch (err) {
    logger.error("seller_storefront_activation_failed", {
      userId: current.identity.user.id,
      error: err instanceof Error ? err.message : String(err),
    });
    return NextResponse.json(
      {
        ok: false,
        error: { code: "INTERNAL_ERROR", message: "Could not activate seller storefront" },
      },
      { status: 500 },
    );
  }
}
