import "server-only";
import { type NextRequest, NextResponse } from "next/server";
import { categories, getDb, services, eq } from "@servyn/db";
import {
  canPublishEnhancedListing,
  canPublishListing,
  computeRolledUpStatus,
  createIdentityRepository,
  getMissingKinds,
  getRequiredKinds,
} from "@servyn/domain-identity";
import { createCatalogRepository, createVendorRepository } from "@servyn/domain-catalog";
import { createLogger } from "@servyn/observability";
import { requireAuth } from "@/lib/auth";
import { generateR2PresignedUrl, getR2Config } from "@/lib/r2-presign";
import { CreateVerificationSchema } from "@servyn/shared";

const logger = createLogger({ service: "web", module: "api.vendor.verifications" });

export async function GET(_req: NextRequest): Promise<NextResponse> {
  const session = await requireAuth();
  const { identity } = session;

  if (!identity.vendorProfile) {
    return NextResponse.json(
      { ok: false, error: { code: "FORBIDDEN", message: "Vendor profile required" } },
      { status: 403 },
    );
  }

  try {
    const db = getDb();
    const repo = createIdentityRepository(db);
    const [verificationList, catalogVendor, serviceTiers] = await Promise.all([
      repo.findVerificationsByVendorId(identity.vendorProfile.id),
      createVendorRepository(db).findVendorProfileById(identity.vendorProfile.id),
      db
        .select({ tier: categories.trustTier })
        .from(services)
        .innerJoin(categories, eq(services.categoryId, categories.id))
        .where(eq(services.vendorId, identity.vendorProfile.id))
        .catch(() => [] as Array<{ tier: string }>),
    ]);
    let hasEnhancedCategory = serviceTiers.some((r) => r.tier === "enhanced");
    if (!hasEnhancedCategory && catalogVendor?.categoryId) {
      const cat = await createCatalogRepository(db)
        .findCategoryById(catalogVendor.categoryId)
        .catch(() => null);
      if (cat?.trustTier === "enhanced") hasEnhancedCategory = true;
    }

    const required = getRequiredKinds(hasEnhancedCategory ? "enhanced" : "standard");
    const missing = getMissingKinds(verificationList, required);
    const rolledUpStatus = computeRolledUpStatus(verificationList, required);
    const publishable = hasEnhancedCategory
      ? canPublishEnhancedListing(identity.vendorProfile, verificationList)
      : canPublishListing(identity.vendorProfile);

    return NextResponse.json({
      ok: true,
      data: {
        verifications: verificationList.map((v) => ({
          id: v.id,
          vendorId: v.vendorId,
          kind: v.kind,
          state: v.state,
          objectKey: v.objectKey,
          expiresOn: v.expiresOn?.toISOString() ?? null,
          metadata: v.metadata !== null ? v.metadata : undefined,
          createdAt: v.createdAt.toISOString(),
          updatedAt: v.updatedAt.toISOString(),
        })),
        rolledUpStatus,
        requiredKinds: required,
        missingKinds: missing,
        canPublish: publishable,
      },
    });
  } catch (err) {
    logger.error("GET /api/v1/vendor/verifications failed", { err });
    return NextResponse.json(
      { ok: false, error: { code: "INTERNAL_ERROR", message: "Failed to load verifications" } },
      { status: 500 },
    );
  }
}

export async function POST(req: NextRequest): Promise<NextResponse> {
  const session = await requireAuth();
  const { identity } = session;

  if (!identity.vendorProfile) {
    return NextResponse.json(
      { ok: false, error: { code: "FORBIDDEN", message: "Vendor profile required" } },
      { status: 403 },
    );
  }

  const body = await req.json().catch(() => null);
  const parsed = CreateVerificationSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: "VALIDATION_ERROR",
          message: parsed.error.issues[0]?.message ?? "Invalid input",
        },
      },
      { status: 400 },
    );
  }

  const r2Config = getR2Config();
  if (!r2Config) {
    logger.warn("R2 config missing — verification upload unavailable", {});
    return NextResponse.json(
      { ok: false, error: { code: "EXTERNAL_SERVICE_ERROR", message: "Document storage unavailable" } },
      { status: 503 },
    );
  }

  try {
    const db = getDb();
    const repo = createIdentityRepository(db);

    const objectKey = `verifications/${identity.vendorProfile.id}/${parsed.data.kind}-${Date.now()}`;

    const verification = await repo.insertVerification({
      vendorId: identity.vendorProfile.id,
      kind: parsed.data.kind,
      state: "pending",
      objectKey,
      expiresOn: parsed.data.expiresOn ? new Date(parsed.data.expiresOn) : null,
      metadata: parsed.data.metadata ?? undefined,
    });

    // Update the rolled-up status on vendor_profiles synchronously (AD-N3)
    const [allVerifications, catalogVendor, tierRows] = await Promise.all([
      repo.findVerificationsByVendorId(identity.vendorProfile.id),
      createVendorRepository(db).findVendorProfileById(identity.vendorProfile.id),
      db
        .select({ tier: categories.trustTier })
        .from(services)
        .innerJoin(categories, eq(services.categoryId, categories.id))
        .where(eq(services.vendorId, identity.vendorProfile.id))
        .catch(() => [] as Array<{ tier: string }>),
    ]);
    let hasEnhanced =
      tierRows.some((r) => r.tier === "enhanced") ||
      parsed.data.kind === "dbs" ||
      parsed.data.kind === "qualification" ||
      parsed.data.kind === "reference" ||
      parsed.data.kind === "insurance";
    if (!hasEnhanced && catalogVendor?.categoryId) {
      const cat = await createCatalogRepository(db)
        .findCategoryById(catalogVendor.categoryId)
        .catch(() => null);
      if (cat?.trustTier === "enhanced") hasEnhanced = true;
    }
    const required = getRequiredKinds(hasEnhanced ? "enhanced" : "standard");
    const newStatus = computeRolledUpStatus(allVerifications, required);
    await repo.updateVendorVerificationStatus(identity.vendorProfile.id, newStatus);

    const uploadUrl = generateR2PresignedUrl(r2Config, {
      method: "PUT",
      objectKey,
      expiresIn: 900,
      contentType: parsed.data.contentType,
    });

    return NextResponse.json(
      {
        ok: true,
        data: {
          verification: {
            id: verification.id,
            vendorId: verification.vendorId,
            kind: verification.kind,
            state: verification.state,
            objectKey: verification.objectKey,
            expiresOn: verification.expiresOn?.toISOString() ?? null,
            metadata: verification.metadata !== null ? verification.metadata : undefined,
            createdAt: verification.createdAt.toISOString(),
            updatedAt: verification.updatedAt.toISOString(),
          },
          uploadUrl,
          objectKey,
        },
      },
      { status: 201 },
    );
  } catch (err) {
    logger.error("POST /api/v1/vendor/verifications failed", { err });
    return NextResponse.json(
      { ok: false, error: { code: "INTERNAL_ERROR", message: "Failed to create verification" } },
      { status: 500 },
    );
  }
}
