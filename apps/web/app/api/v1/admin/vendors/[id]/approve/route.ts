import "server-only";
import { NextResponse } from "next/server";
import { getDb, vendorProfiles, auditLog } from "@servyn/db";
import { eq } from "@servyn/db";
import { createLogger } from "@servyn/observability";
import { requireAdminApi } from "@/lib/admin-auth";
import { newUlid } from "@servyn/core";

const logger = createLogger({ service: "web", module: "api.admin.vendors.approve" });

export async function PATCH(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const gate = await requireAdminApi("admin.vendors.moderate");
  if (!gate.ok) return gate.response;
  const { session } = gate;

  const { id } = await params;
  const db = getDb();
  try {
    const [vendor] = await db
      .select({ id: vendorProfiles.id })
      .from(vendorProfiles)
      .where(eq(vendorProfiles.id, id))
      .limit(1);

    if (!vendor) {
      return NextResponse.json(
        { ok: false, error: { code: "NOT_FOUND", message: "Vendor not found" } },
        { status: 404 },
      );
    }

    await db.transaction(async (tx) => {
      await tx
        .update(vendorProfiles)
        .set({ verificationStatus: "verified", updatedAt: new Date() })
        .where(eq(vendorProfiles.id, id));

      await tx.insert(auditLog).values({
        id: newUlid(),
        actorId: session.identity.user.id,
        action: "vendor.approved",
        resourceType: "vendor",
        resourceId: id,
        metadata: null,
        at: Date.now(),
      });
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    logger.error("PATCH /api/v1/admin/vendors/[id]/approve failed", {
      err: err instanceof Error ? err.message : String(err),
    });
    return NextResponse.json(
      { ok: false, error: { code: "INTERNAL_ERROR", message: "Failed to approve vendor" } },
      { status: 500 },
    );
  }
}
