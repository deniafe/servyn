import "server-only";
import { type NextRequest, NextResponse } from "next/server";
import { z } from "zod/v4";
import { getDb, exportJobs, auditLog, notifications } from "@servyn/db";
import { eq } from "@servyn/db";
import { createLogger } from "@servyn/observability";
import { requireAdminApi } from "@/lib/admin-auth";
import { newUlid } from "@servyn/core";

const logger = createLogger({ service: "web", module: "api.admin.data-rights.process" });

const BodySchema = z.object({
  objectKey: z.string().min(1, "R2 object key is required"),
});

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const gate = await requireAdminApi("admin.data_rights.manage");
  if (!gate.ok) return gate.response;
  const { session } = gate;

  const { id } = await params;
  const parsed = BodySchema.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: { code: "BAD_REQUEST", message: "objectKey is required" } },
      { status: 400 },
    );
  }

  const { objectKey } = parsed.data;
  const actorId = session.identity.user.id;
  const db = getDb();

  try {
    const [job] = await db
      .select({
        id: exportJobs.id,
        vendorId: exportJobs.vendorId,
        state: exportJobs.state,
        kind: exportJobs.kind,
      })
      .from(exportJobs)
      .where(eq(exportJobs.id, id))
      .limit(1);

    if (!job) {
      return NextResponse.json(
        { ok: false, error: { code: "NOT_FOUND", message: "Export job not found" } },
        { status: 404 },
      );
    }

    await db.transaction(async (tx) => {
      await tx
        .update(exportJobs)
        .set({ state: "completed", objectKey, updatedAt: new Date() })
        .where(eq(exportJobs.id, id));

      await tx.insert(notifications).values({
        id: newUlid(),
        userId: job.vendorId,
        channel: "in_app",
        type: "GdprExportReady",
        payload: {
          title: "Your data export is ready",
          body: "Your GDPR data export has been prepared and is available in your account privacy settings.",
          url: "/account/privacy",
        },
        createdAt: new Date(),
      });

      await tx.insert(auditLog).values({
        id: newUlid(),
        actorId,
        action: "gdpr_export.completed",
        resourceType: "export_job",
        resourceId: id,
        metadata: { objectKey, kind: job.kind },
        at: Date.now(),
      });
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    logger.error("PATCH /api/v1/admin/data-rights/[id] failed", {
      err: err instanceof Error ? err.message : String(err),
    });
    return NextResponse.json(
      { ok: false, error: { code: "INTERNAL_ERROR", message: "Failed to update export job" } },
      { status: 500 },
    );
  }
}
