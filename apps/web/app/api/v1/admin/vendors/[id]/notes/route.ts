import "server-only";
import { type NextRequest, NextResponse } from "next/server";
import { z } from "zod/v4";
import { getDb, vendorProfiles, auditLog } from "@servyn/db";
import { eq } from "@servyn/db";
import { createLogger } from "@servyn/observability";
import { requireAdminApi } from "@/lib/admin-auth";
import { newUlid } from "@servyn/core";

const logger = createLogger({ service: "web", module: "api.admin.vendors.notes" });

const BodySchema = z.object({
  note: z.string().min(1, "Note is required").max(2000),
});

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const gate = await requireAdminApi("admin.vendors.moderate");
  if (!gate.ok) return gate.response;
  const { session } = gate;

  const { id } = await params;
  const parsed = BodySchema.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: { code: "BAD_REQUEST", message: "note is required" } },
      { status: 400 },
    );
  }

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

    await db.insert(auditLog).values({
      id: newUlid(),
      actorId: session.identity.user.id,
      action: "vendor.note_added",
      resourceType: "vendor",
      resourceId: id,
      metadata: { note: parsed.data.note },
      at: Date.now(),
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    logger.error("POST /api/v1/admin/vendors/[id]/notes failed", {
      err: err instanceof Error ? err.message : String(err),
    });
    return NextResponse.json(
      { ok: false, error: { code: "INTERNAL_ERROR", message: "Failed to save note" } },
      { status: 500 },
    );
  }
}
