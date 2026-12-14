import "server-only";
import { NextResponse } from "next/server";
import { getDb } from "@servyn/db";
import { createAdminRepository } from "@servyn/domain-admin";
import { createIdentityRepository } from "@servyn/domain-identity";
import { createLogger } from "@servyn/observability";
import { requireRole } from "@/lib/auth";
import { enforceRateLimit } from "@/lib/api-guard";

const logger = createLogger({
  service: "web",
  module: "api.vendor.verifications.accept-safeguarding-policy",
});

export async function PATCH(): Promise<NextResponse> {
  const gate = await requireRole("vendor", {});
  if (!gate.allowed) {
    return NextResponse.json(
      { ok: false, error: { code: "FORBIDDEN", message: "Vendor role required." } },
      { status: 403 },
    );
  }

  const rateLimited = await enforceRateLimit("api", gate.session.identity.user.id as string);
  if (rateLimited) return rateLimited;

  const { identity } = gate.session;
  if (!identity.vendorProfile) {
    return NextResponse.json(
      { ok: false, error: { code: "FORBIDDEN", message: "Vendor profile not found." } },
      { status: 403 },
    );
  }

  const acceptedAt = new Date();
  const db = getDb();
  const repo = createIdentityRepository(db);

  try {
    await repo.updateSafeguardingPolicyAccepted(identity.vendorProfile.id, acceptedAt);
    await createAdminRepository(db).insertAuditLogEntry({
      actorId: identity.user.id,
      action: "vendor.safeguarding_policy_accepted",
      resourceType: "vendor_profile",
      resourceId: identity.vendorProfile.id as string,
      metadata: { acceptedAt: acceptedAt.toISOString() },
      at: Date.now(),
    });
    logger.info("safeguarding policy accepted", { vendorId: identity.vendorProfile.id });
    return NextResponse.json({ ok: true, data: { acceptedAt: acceptedAt.toISOString() } });
  } catch (err) {
    logger.error("safeguarding policy acceptance failed", {
      vendorId: identity.vendorProfile.id,
      error: err instanceof Error ? err.message : String(err),
    });
    return NextResponse.json(
      { ok: false, error: { code: "INTERNAL_ERROR", message: "Could not record policy acceptance." } },
      { status: 500 },
    );
  }
}
