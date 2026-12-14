import "server-only";
import { NextResponse } from "next/server";
import { getDb, exportJobs, auditLog } from "@servyn/db";
import { eq } from "@servyn/db";
import { createLogger } from "@servyn/observability";
import { requireAdminApi } from "@/lib/admin-auth";
import { generateR2PresignedUrl, getR2Config } from "@/lib/r2-presign";
import { newUlid } from "@servyn/core";

const logger = createLogger({ service: "web", module: "api.admin.data-rights.signed-url" });

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const gate = await requireAdminApi("admin.data_rights.manage");
  if (!gate.ok) return gate.response;
  const { session } = gate;

  const { id } = await params;
  const db = getDb();

  try {
    const [job] = await db
      .select({ id: exportJobs.id, objectKey: exportJobs.objectKey, state: exportJobs.state })
      .from(exportJobs)
      .where(eq(exportJobs.id, id))
      .limit(1);

    if (!job) {
      return NextResponse.json(
        { ok: false, error: { code: "NOT_FOUND", message: "Export job not found" } },
        { status: 404 },
      );
    }

    if (!job.objectKey) {
      return NextResponse.json(
        { ok: false, error: { code: "NOT_FOUND", message: "Export file not yet attached" } },
        { status: 404 },
      );
    }

    const r2Config = getR2Config();
    if (!r2Config) {
      return NextResponse.json(
        { ok: false, error: { code: "NOT_IMPLEMENTED", message: "R2 storage is not configured" } },
        { status: 501 },
      );
    }

    const url = generateR2PresignedUrl(r2Config, {
      method: "GET",
      objectKey: job.objectKey,
      expiresIn: 300,
    });

    await db.insert(auditLog).values({
      id: newUlid(),
      actorId: session.identity.user.id,
      action: "gdpr_export.signed_url_issued",
      resourceType: "export_job",
      resourceId: id,
      metadata: { objectKey: job.objectKey },
      at: Date.now(),
    });

    return NextResponse.json({ ok: true, data: { url } });
  } catch (err) {
    logger.error("GET /api/v1/admin/data-rights/[id]/signed-url failed", {
      err: err instanceof Error ? err.message : String(err),
    });
    return NextResponse.json(
      { ok: false, error: { code: "INTERNAL_ERROR", message: "Failed to generate signed URL" } },
      { status: 500 },
    );
  }
}
