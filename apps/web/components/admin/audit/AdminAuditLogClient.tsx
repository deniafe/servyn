"use client";

import * as React from "react";
import { useRouter, usePathname, useSearchParams } from "next/navigation";
import { ChevronDown, ChevronRight } from "lucide-react";
import { extractApiError } from "@/components/admin/admin-fetch";

export interface AuditLogEntry {
  id: string;
  actorId: string;
  actorEmail?: string | null;
  action: string;
  resourceType: string;
  resourceId: string;
  metadata: unknown;
  at: number; // epoch-ms
}

interface Props {
  entries: AuditLogEntry[];
  nextCursor: number | null;
}

const RESOURCE_TYPES = [
  "all",
  "booking",
  "payment",
  "order",
  "vendor",
  "user",
  "service",
  "support_ticket",
  "sla_config",
  "fee_config",
  "policy_version",
];

export function AdminAuditLogClient({ entries, nextCursor }: Props) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const activeType = searchParams.get("resourceType") ?? "all";
  const [actorEmail, setActorEmail] = React.useState(searchParams.get("actorEmail") ?? "");
  const [fromDate, setFromDate] = React.useState(searchParams.get("from") ?? "");
  const [toDate, setToDate] = React.useState(searchParams.get("to") ?? "");
  const [expandedId, setExpandedId] = React.useState<string | null>(null);
  const [exporting, setExporting] = React.useState(false);
  const [exportNotice, setExportNotice] = React.useState<{
    kind: "ok" | "err";
    message: string;
  } | null>(null);

  function pushParams(updates: Record<string, string>) {
    const params = new URLSearchParams(searchParams.toString());
    params.delete("cursor");
    Object.entries(updates).forEach(([k, v]) => {
      if (v && v !== "all") params.set(k, v);
      else params.delete(k);
    });
    router.push(`${pathname}?${params.toString()}`);
  }

  function handleFilterSubmit(e: React.FormEvent) {
    e.preventDefault();
    pushParams({ actorEmail: actorEmail.trim(), from: fromDate, to: toDate });
  }

  function loadMore() {
    if (!nextCursor) return;
    const params = new URLSearchParams(searchParams.toString());
    params.set("cursor", String(nextCursor));
    router.push(`${pathname}?${params.toString()}`);
  }

  async function handleExport() {
    setExporting(true);
    setExportNotice(null);
    try {
      const qs = new URLSearchParams();
      if (activeType && activeType !== "all") qs.set("resourceType", activeType);
      if (actorEmail.trim()) qs.set("actorEmail", actorEmail.trim());
      if (fromDate) qs.set("from", fromDate);
      if (toDate) qs.set("to", toDate);
      const query = qs.toString();
      const res = await fetch(`/api/v1/admin/audit/export${query ? `?${query}` : ""}`);
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(extractApiError(data, "Failed to export audit log"));
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `servyn-audit-log-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setExportNotice({
        kind: "ok",
        message: "Audit log CSV downloaded.",
      });
    } catch (err) {
      setExportNotice({
        kind: "err",
        message: err instanceof Error ? err.message : "Failed to export audit log",
      });
    } finally {
      setExporting(false);
    }
  }

  return (
    <div>
      {/* Controls */}
      <div className="mb-5 flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-2">
          <label className="text-[12px] font-semibold text-mut">Resource type:</label>
          <select
            value={activeType}
            onChange={(e) => pushParams({ resourceType: e.target.value })}
            className="rounded-md border border-line-2 bg-surface-2 px-3 py-1.5 text-[13px] text-ink focus:border-gold-500 focus:outline-none"
          >
            {RESOURCE_TYPES.map((t) => (
              <option key={t} value={t}>
                {t === "all" ? "All types" : t.replace(/_/g, " ")}
              </option>
            ))}
          </select>
        </div>
        <form onSubmit={handleFilterSubmit} className="flex flex-wrap items-center gap-2">
          <input
            value={actorEmail}
            onChange={(e) => setActorEmail(e.target.value)}
            placeholder="Actor email…"
            aria-label="Filter by actor email"
            className="w-44 rounded-md border border-line-2 bg-surface-2 px-3 py-1.5 text-[13px] text-ink focus:border-gold-500 focus:bg-surface focus:outline-none"
          />
          <input
            type="date"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            aria-label="From date"
            className="rounded-md border border-line-2 bg-surface-2 px-2.5 py-1.5 text-[12.5px] text-ink focus:border-gold-500 focus:bg-surface focus:outline-none"
          />
          <span className="text-[12px] text-mut">to</span>
          <input
            type="date"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
            aria-label="To date"
            className="rounded-md border border-line-2 bg-surface-2 px-2.5 py-1.5 text-[12.5px] text-ink focus:border-gold-500 focus:bg-surface focus:outline-none"
          />
          <button
            type="submit"
            className="rounded-full border border-line-2 bg-surface-2 px-3.5 py-1.5 text-[12.5px] font-medium text-ink-2 hover:bg-surface hover:text-ink"
          >
            Apply
          </button>
        </form>
        <button
          onClick={handleExport}
          disabled={exporting}
          className="ml-auto rounded-full border border-line-2 bg-surface-2 px-4 py-1.5 text-[12.5px] font-medium text-ink-2 hover:bg-surface hover:text-ink disabled:opacity-50"
        >
          {exporting ? "Exporting…" : "Export CSV"}
        </button>
      </div>

      {exportNotice && (
        <p
          className={`mb-4 rounded-md px-3.5 py-2.5 text-[13px] ${
            exportNotice.kind === "ok"
              ? "bg-mint text-mint-d"
              : "bg-blush text-blush-d"
          }`}
        >
          {exportNotice.message}
        </p>
      )}

      {entries.length === 0 ? (
        <div className="rounded-lg border border-dashed border-line bg-surface py-16 text-center shadow-soft">
          <p className="font-serif text-[1.1rem] font-semibold text-ink">No audit entries</p>
          <p className="mt-1 text-[13.5px] text-mut">
            Entries will appear as admin actions are performed.
          </p>
        </div>
      ) : (
        <>
          <div className="overflow-x-auto rounded-lg border border-line bg-surface shadow-soft">
            <table className="w-full text-[13px]">
              <thead>
                <tr className="bg-leaf-900">
                  {["Timestamp", "Actor", "Action", "Resource type", "Resource ID", ""].map(
                    (h) => (
                      <th
                        key={h}
                        className="px-3 py-3 text-left text-[11px] font-bold uppercase tracking-[0.08em] text-gold-300"
                      >
                        {h}
                      </th>
                    ),
                  )}
                </tr>
              </thead>
              <tbody>
                {entries.map((entry, i) => (
                  <React.Fragment key={entry.id}>
                    <tr
                      className={`border-b border-line last:border-0 ${i % 2 === 1 ? "bg-surface-2" : "bg-surface"}`}
                    >
                      <td className="px-3 py-2.5 text-mut tabular-nums">
                        {new Date(entry.at).toLocaleString("en-GB", {
                          timeZone: "Europe/London",
                          day: "2-digit",
                          month: "short",
                          year: "numeric",
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </td>
                      <td className="px-3 py-2.5">
                        <span className="text-[12px] text-ink-2">
                          {entry.actorEmail ?? `${entry.actorId.slice(0, 10)}…`}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 font-medium text-ink">
                        {entry.action}
                      </td>
                      <td className="px-3 py-2.5 text-ink-2">
                        {entry.resourceType}
                      </td>
                      <td className="px-3 py-2.5">
                        <span className="text-[11.5px] text-ink-2">
                          {entry.resourceId.slice(0, 10)}…
                        </span>
                      </td>
                      <td className="px-3 py-2.5">
                        {entry.metadata !== null && entry.metadata !== undefined && (
                          <button
                            onClick={() =>
                              setExpandedId(expandedId === entry.id ? null : entry.id)
                            }
                            className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[12px] text-mut hover:bg-surface-2 hover:text-ink"
                          >
                            {expandedId === entry.id ? (
                              <ChevronDown className="size-3.5" />
                            ) : (
                              <ChevronRight className="size-3.5" />
                            )}
                            Metadata
                          </button>
                        )}
                      </td>
                    </tr>
                    {expandedId === entry.id && (
                      <tr
                        className={i % 2 === 1 ? "bg-surface-2" : "bg-surface"}
                      >
                        <td colSpan={6} className="border-b border-line px-3 pb-3 pt-0">
                          <pre className="overflow-x-auto rounded-md bg-leaf-950/5 p-3 text-[11.5px] text-ink-2">
                            {JSON.stringify(entry.metadata, null, 2)}
                          </pre>
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                ))}
              </tbody>
            </table>
          </div>

          {nextCursor !== null && (
            <div className="mt-4 flex justify-center">
              <button
                onClick={loadMore}
                className="rounded-full border border-line-2 bg-surface-2 px-5 py-2 text-[13px] font-medium text-ink-2 hover:bg-surface hover:text-ink"
              >
                Load more
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
