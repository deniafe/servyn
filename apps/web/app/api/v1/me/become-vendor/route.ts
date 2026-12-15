import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";
import { asUserId } from "@servyn/core";
import { getDb } from "@servyn/db";
import { createCatalogRepository, createVendorRepository } from "@servyn/domain-catalog";
import {
  BecomeVendorInputSchema,
  becomeVendor,
  createIdentityRepository,
  resolveRoles,
} from "@servyn/domain-identity";
import { ACTIVE_ROLE_COOKIE, getCurrentIdentity } from "@/lib/auth";
import { createApiLogger, enforceRateLimit } from "@/lib/api-guard";
import { verifyInviteToken } from "@/lib/invite-token";

const BecomeVendorTaxonomySchema = z.object({
  categoryId: z.string().trim().min(1).optional(),
  bookingModel: z.enum(["request", "instant", "quote"]).optional(),
  locationSlug: z.string().trim().min(1).optional(),
  inviteToken: z.string().trim().min(1).optional(),
});

const logger = createApiLogger("api.me.become-vendor");

export async function POST(request: Request): Promise<NextResponse> {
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

  const body: unknown = await request.json().catch(() => null);
  const parsed = BecomeVendorInputSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: { code: "VALIDATION_ERROR", message: "Invalid vendor details" } },
      { status: 400 },
    );
  }

  try {
    const db = getDb();
    const repo = createIdentityRepository(db);
    const vendorProfile = await becomeVendor(repo, asUserId(current.identity.user.id), parsed.data);

    const extra = BecomeVendorTaxonomySchema.safeParse(body);
    if (
      extra.success &&
      (extra.data.categoryId || extra.data.bookingModel || extra.data.locationSlug)
    ) {
      const catalogRepo = createCatalogRepository(db);
      const vendorRepo = createVendorRepository(db);

      let validCategoryId: string | undefined;
      if (extra.data.categoryId) {
        const cat = await catalogRepo.findCategoryById(extra.data.categoryId);
        if (cat && cat.kind === "service") {
          validCategoryId = cat.id as string;
        }
      }

      let serviceAreaCenter: { lat: number; lng: number } | undefined;
      if (extra.data.locationSlug) {
        const loc = await catalogRepo.findLocationBySlug(extra.data.locationSlug);
        if (loc) {
          serviceAreaCenter = loc.center;
        }
      }

      await vendorRepo.updateVendorProfile(vendorProfile.id as string, {
        ...(validCategoryId !== undefined ? { categoryId: validCategoryId } : {}),
        ...(extra.data.bookingModel !== undefined ? { bookingModel: extra.data.bookingModel } : {}),
        ...(serviceAreaCenter !== undefined ? { serviceAreaCenter } : {}),
      });
    }

    const cookieStore = await cookies();
    const resolvedInviteToken =
      (extra.success ? extra.data.inviteToken : undefined) ??
      cookieStore.get("sv_vendor_invite")?.value?.trim();

    // Claim/complete vendor invitation if a valid inviteToken was supplied (AD-48)
    if (resolvedInviteToken) {
      const secret = process.env["INVITE_TOKEN_SECRET"];
      if (secret) {
        const verified = await verifyInviteToken(resolvedInviteToken, secret);
        if (verified.ok) {
          const invitation = await repo
            .findVendorInvitationByToken(resolvedInviteToken)
            .catch(() => null);
          if (
            invitation &&
            (invitation.status === "pending" ||
              (invitation.status === "claimed" && !invitation.claimedVendorId))
          ) {
            await repo
              .claimVendorInvitation(invitation.id, vendorProfile.id as string)
              .catch((err) => {
                logger.warn("vendor_invitation_claim_failed", {
                  invitationId: invitation.id,
                  error: err instanceof Error ? err.message : String(err),
                });
              });
          }
        }
      }
      cookieStore.delete("sv_vendor_invite");
    }

    const roles = resolveRoles(
      current.identity.user,
      current.identity.customerProfile,
      vendorProfile,
    );

    cookieStore.set(ACTIVE_ROLE_COOKIE, "vendor", {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      secure: process.env.NODE_ENV === "production",
    });

    logger.info("vendor_profile_activated", { userId: current.identity.user.id });

    return NextResponse.json({
      ok: true,
      vendorProfile,
      roles,
    });
  } catch (err) {
    logger.error("vendor_profile_activation_failed", {
      userId: current.identity.user.id,
      error: err instanceof Error ? err.message : String(err),
    });
    return NextResponse.json(
      {
        ok: false,
        error: { code: "INTERNAL_ERROR", message: "Could not activate vendor profile" },
      },
      { status: 500 },
    );
  }
}
