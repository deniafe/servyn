import { Suspense } from "react";
import type { Metadata } from "next";
import { asUserId, asVendorId } from "@servyn/core";
import { getDb } from "@servyn/db";
import { createAdminRepository } from "@servyn/domain-admin";
import { createPaymentsRepository } from "@servyn/domain-payments";
import {
  ExportJobDtoSchema,
  VendorStatementDtoSchema,
  type ExportJobDto,
  type VendorStatementDto,
} from "@servyn/shared";
import { requireRole } from "@/lib/auth";
import { VendorExportsClient } from "@/components/vendor/VendorExportsClient";

export const metadata: Metadata = {
  title: "Reports & exports — Servyn Vendor",
  robots: { index: false, follow: false },
};

async function VendorExportsContent() {
  const gate = await requireRole("vendor", { returnTo: "/vendor/exports" });
  if (!gate.allowed) return null;

  const { identity } = gate.session;
  const vendor = identity.vendorProfile;
  if (!vendor?.id) return null;

  let initialExports: ExportJobDto[] = [];
  let initialStatements: VendorStatementDto[] = [];

  try {
    const db = getDb();
    const [jobs, rawStatements] = await Promise.all([
      createAdminRepository(db).findExportJobsByVendorId(asUserId(identity.user.id as string)),
      createPaymentsRepository(db).getVendorStatements(asVendorId(vendor.id as string)),
    ]);
    initialExports = jobs.map((j) =>
      ExportJobDtoSchema.parse({
        id: j.id,
        kind: j.kind,
        format: j.format,
        state: j.state,
        rangeFrom: j.rangeFrom.toISOString(),
        rangeTo: j.rangeTo.toISOString(),
        createdAt: j.createdAt.toISOString(),
      }),
    );
    initialStatements = rawStatements.map((s) => VendorStatementDtoSchema.parse(s));
  } catch {
    // Graceful fallback to empty lists
  }

  const now = new Date();
  const londonFormatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/London",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  const defaultTo = londonFormatter.format(now);
  const defaultFrom = londonFormatter.format(
    new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000),
  );

  return (
    <VendorExportsClient
      initialExports={initialExports}
      initialStatements={initialStatements}
      defaultFrom={defaultFrom}
      defaultTo={defaultTo}
    />
  );
}

export default function VendorExportsPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-[860px] space-y-6">
          <div className="h-10 w-48 animate-pulse rounded-full bg-surface" />
          <div className="h-64 animate-pulse rounded-lg border border-line bg-surface" />
          <div className="h-48 animate-pulse rounded-lg border border-line bg-surface" />
        </div>
      }
    >
      <VendorExportsContent />
    </Suspense>
  );
}
