"use client";

import * as React from "react";
import Link from "next/link";
import type { ExportJobDto, VendorStatementDto } from "@servyn/shared";
import { toast } from "@/lib/toast";
import { ExportBuilderSection } from "@/components/vendor/ExportBuilderSection";
import { PastExportsTable } from "@/components/vendor/PastExportsTable";
import { StatementsSection } from "@/components/vendor/StatementsSection";

interface Props {
  initialExports: ExportJobDto[];
  initialStatements: VendorStatementDto[];
  defaultFrom: string;
  defaultTo: string;
}

export function VendorExportsClient({
  initialExports,
  initialStatements,
  defaultFrom,
  defaultTo,
}: Props) {
  const [exports, setExports] = React.useState<ExportJobDto[]>(initialExports);

  const refresh = React.useCallback(async () => {
    try {
      const res = await fetch("/api/v1/vendor/exports");
      const data = (await res.json()) as {
        ok: boolean;
        data?: { exports: ExportJobDto[] };
        error?: { message?: string };
      };
      if (!res.ok || !data.ok || !data.data) {
        throw new Error(data.error?.message ?? "Failed to refresh exports.");
      }
      setExports(data.data.exports);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to refresh exports.");
    }
  }, []);

  return (
    <div className="mx-auto max-w-[860px] space-y-8">
      {/* Header */}
      <div>
        <Link href="/vendor" className="text-[13px] font-medium text-leaf-700 hover:underline">
          ← Back to dashboard
        </Link>
        <div className="mt-3">
          <span className="inline-flex rounded-full border border-gold-300 bg-gold-100 px-3 py-1 text-[11.5px] font-bold text-butter-d">
            Reports &amp; exports
          </span>
        </div>
        <h1 className="mt-2 font-serif text-[clamp(1.5rem,2.5vw,2rem)] font-semibold leading-tight text-ink">
          Reports &amp; exports
        </h1>
        <p className="mt-1.5 text-[14px] text-mut">
          Download your earnings records. These are records you can share with your accountant.
        </p>
      </div>

      {/* Export builder */}
      <ExportBuilderSection
        onExportCreated={() => void refresh()}
        defaultFrom={defaultFrom}
        defaultTo={defaultTo}
      />

      {/* Past exports */}
      <section>
        <div className="mb-4 flex items-center justify-between gap-2">
          <h2 className="font-serif text-[1.1rem] font-semibold text-ink">Past exports</h2>
          <button
            type="button"
            onClick={() => void refresh()}
            className="cursor-pointer text-[12.5px] font-semibold text-leaf-700 hover:underline"
          >
            Refresh
          </button>
        </div>
        <PastExportsTable exports={exports} />
      </section>

      {/* Statements */}
      <section>
        <h2 className="mb-1 font-serif text-[1.1rem] font-semibold text-ink">Monthly statements</h2>
        <p className="mb-4 text-[12.5px] text-mut">
          One statement per calendar month with released earnings. Download PDF to share with your
          accountant. Servyn Ltd does not provide accounting or tax advice.
        </p>
        <StatementsSection
          statements={initialStatements}
          onStatementQueued={() => void refresh()}
        />
      </section>
    </div>
  );
}
