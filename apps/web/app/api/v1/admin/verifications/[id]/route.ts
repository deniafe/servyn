import "server-only";
import { type NextRequest, NextResponse } from "next/server";
import { z } from "zod/v4";
import { getDb, auditLog, vendorProfiles, notifications } from "@servyn/db";
import { eq } from "@servyn/db";
import { createIdentityRepository } from "@servyn/domain-identity";
import { createLogger } from "@servyn/observability";
import { requireAdminApi } from "@/lib/admin-auth";
import { newUlid } from "@servyn/core";


const logger = createLogger({ service: "web", module: "api.admin.verifications.action" });

const BodySchema = z.object({
  action: z.enum(["approve", "reject", "request_info"]),
  note: z.string().optional().default(""),
});

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const gate = await requireAdminApi("admin.verifications.review");
  if (!gate.ok) return gate.response;
  const { session } = gate;

  const { id } = await params;
  const parsed = BodySchema.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: { code: "BAD_REQUEST", message: "action is required" } },
      { status: 400 },
    );
  }

  const { action, note } = parsed.data;
  const actorId = session.identity.user.id;
  const db = getDb();

  try {
    const identityRepo = createIdentityRepository(db);
    const verification = await identityRepo.findVerificationById(id as Parameters<typeof identityRepo.findVerificationById>[0]);
    if (!verification) {
      return NextResponse.json(
        { ok: false, error: { code: "NOT_FOUND", message: "Verification not found" } },
        { status: 404 },
      );
    }

    if (action === "approve") {
      await identityRepo.updateVerificationState(
        id as Parameters<typeof identityRepo.updateVerificationState>[0],
        "verified",
      );
      // Update vendor profile verification status
      await db
        .update(vendorProfiles)
        .set({ verificationStatus: "verified", updatedAt: new Date() })
        .where(eq(vendorProfiles.id, verification.vendorId));
    } else if (action === "reject") {
      await identityRepo.updateVerificationState(
        id as Parameters<typeof identityRepo.updateVerificationState>[0],
        "rejected",
      );
    } else {
      // request_info — keep state as pending, create in-app notification for vendor owner
      const [vendor] = await db
        .select({ userId: vendorProfiles.userId })
        .from(vendorProfiles)
        .where(eq(vendorProfiles.id, verification.vendorId))
        .limit(1);

      if (vendor) {
        await db.insert(notifications).values({
          id: newUlid(),
          userId: vendor.userId,
          channel: "in_app",
          type: "VerificationInfoRequested",
          payload: {
            title: "More information needed",
            body: note || "Please provide additional information for your verification.",
          },
          createdAt: new Date(),
        });
      }
    }

    // Write audit log
    await db.insert(auditLog).values({
      id: newUlid(),
      actorId,
      action: `verification.${action}`,
      resourceType: "verification",
      resourceId: id,
      metadata: note ? { note } : null,
      at: Date.now(),
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    logger.error("PATCH /api/v1/admin/verifications/[id] failed", {
      err: err instanceof Error ? err.message : String(err),
    });
    return NextResponse.json(
      { ok: false, error: { code: "INTERNAL_ERROR", message: "Failed" } },
      { status: 500 },
    );
  }
}
