"use client";

import * as React from "react";
import Link from "next/link";
import { Dialog } from "radix-ui";
import { useRouter } from "next/navigation";
import { Check, Copy, X } from "lucide-react";
import { extractApiError } from "@/components/admin/admin-fetch";

export interface ExportJobRow {
  id: string;
  kind: string;
  state: string;
  objectKey: string | null;
  createdAt: string; // ISO
}

export interface ErasureRequestRow {
  id: string;
  userId: string;
  userEmail: string;
  state: string;
  createdAt: string; // ISO
}

interface Props {
  exportJobs: ExportJobRow[];
  erasureRequests?: ErasureRequestRow[];
}

const STATE_PILL: Record<string, string> = {
  pending: "bg-butter text-butter-d",
  processing: "bg-sky text-sky-d",
  completed: "bg-mint text-mint-d",
  failed: "bg-blush text-blush-d",
};

function ProcessExportDialog({ jobId }: { jobId: string }) {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [objectKey, setObjectKey] = React.useState("");
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/v1/admin/data-rights/${jobId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ objectKey: objectKey.trim() }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(extractApiError(data, "Failed to complete export job"));
      }
      setOpen(false);
      setObjectKey("");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setLoading(false);
    }
  }

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger asChild>
        <button
          type="button"
          className="rounded-full bg-leaf-900 px-3 py-1 text-[12px] font-medium text-cream hover:bg-leaf-800"
        >
          Process
        </button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-240 bg-leaf-950/55 backdrop-blur-xs" />
        <Dialog.Content className="fixed left-1/2 top-1/2 z-240 w-[min(460px,94vw)] -translate-x-1/2 -translate-y-1/2 rounded-lg border border-line bg-surface p-6 shadow-modal">
          <div className="mb-5 flex items-start justify-between">
            <div>
              <Dialog.Title className="font-serif text-[1.1rem] font-semibold text-ink">
                Mark GDPR export ready
              </Dialog.Title>
              <Dialog.Description className="mt-0.5 text-[13px] text-mut">
                Enter the R2 object key for the generated archive. The user will be notified.
              </Dialog.Description>
            </div>
            <Dialog.Close asChild>
              <button className="ml-4 rounded-md p-1 text-mut hover:text-ink" aria-label="Close">
                <X className="size-4" />
              </button>
            </Dialog.Close>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="mb-1.5 block text-[12.5px] font-semibold text-ink-2">
                R2 object key
              </label>
              <input
                value={objectKey}
                onChange={(e) => setObjectKey(e.target.value)}
                required
                placeholder="exports/gdpr/2026-12-13/user_123.zip"
                className="w-full rounded-md border border-line-2 bg-surface-2 px-3 py-2 text-[13.5px] text-ink focus:border-gold-500 focus:bg-surface focus:outline-none"
              />
            </div>

            {error && (
              <p className="rounded-md bg-blush px-3 py-2 text-[12.5px] text-blush-d">{error}</p>
            )}

            <div className="flex justify-end gap-2">
              <Dialog.Close asChild>
                <button
                  type="button"
                  className="rounded-full border border-line-2 bg-surface-2 px-4 py-2 text-[13px] font-medium text-ink-2 hover:bg-surface hover:text-ink"
                >
                  Cancel
                </button>
              </Dialog.Close>
              <button
                type="submit"
                disabled={loading || !objectKey.trim()}
                className="rounded-full bg-linear-to-b from-grad-gold-1 to-grad-gold-2 px-4 py-2 text-[13px] font-semibold text-gold-ink shadow-gold disabled:opacity-50"
              >
                {loading ? "Saving…" : "Mark ready"}
              </button>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function CopySignedUrlButton({ jobId }: { jobId: string }) {
  const [loading, setLoading] = React.useState(false);
  const [copied, setCopied] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  async function handleCopy() {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/v1/admin/data-rights/${jobId}/signed-url`);
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(extractApiError(data, "Could not generate signed URL"));
      }
      const url = (data as { data?: { url?: string } }).data?.url;
      if (!url) throw new Error("No signed URL returned");
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to copy URL");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex items-center gap-2">
      <button
        type="button"
        onClick={handleCopy}
        disabled={loading}
        className="inline-flex items-center gap-1 rounded-full border border-line-2 bg-surface-2 px-3 py-1 text-[12px] font-medium text-ink-2 hover:bg-surface hover:text-ink disabled:opacity-50"
      >
        {copied ? <Check className="size-3 text-mint-d" /> : <Copy className="size-3" />}
        {loading ? "Generating…" : copied ? "Copied" : "Copy signed URL"}
      </button>
      {error && <span className="text-[11.5px] text-blush-d">{error}</span>}
    </div>
  );
}

export function AdminDataRightsClient({ exportJobs, erasureRequests = [] }: Props) {
  const [tab, setTab] = React.useState<"exports" | "erasure">("exports");

  return (
    <div>
      {/* Tab switcher */}
      <div className="mb-5 flex items-center gap-1 w-fit rounded-full border border-line bg-surface p-1">
        {(["exports", "erasure"] as const).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`rounded-full px-4 py-1.5 text-[13px] font-medium transition-colors ${
              tab === t ? "bg-leaf-900 text-cream" : "text-ink-2 hover:bg-surface-2"
            }`}
          >
            {t === "exports"
              ? `GDPR exports (${exportJobs.length})`
              : `Erasure requests (${erasureRequests.length})`}
          </button>
        ))}
      </div>

      {tab === "exports" && (
        <>
          {exportJobs.length === 0 ? (
            <div className="rounded-lg border border-dashed border-line bg-surface py-16 text-center shadow-soft">
              <p className="font-serif text-[1.1rem] font-semibold text-ink">
                No GDPR export jobs
              </p>
              <p className="mt-1 text-[13.5px] text-mut">
                Export jobs will appear here when users request their data.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto rounded-lg border border-line bg-surface shadow-soft">
              <table className="w-full text-[13.5px]">
                <thead>
                  <tr className="bg-leaf-900">
                    {["Job ID", "Kind", "State", "Object key", "Requested", "Actions"].map((h) => (
                      <th
                        key={h}
                        className="px-4 py-3 text-left text-[11px] font-bold uppercase tracking-[0.08em] text-gold-300"
                      >
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {exportJobs.map((j, i) => (
                    <tr
                      key={j.id}
                      className={`border-b border-line last:border-0 ${i % 2 === 1 ? "bg-surface-2" : "bg-surface"}`}
                    >
                      <td className="px-4 py-2.5">
                        <span className="text-[12px] text-ink-2">
                          {j.id.slice(0, 10)}…
                        </span>
                      </td>
                      <td className="px-4 py-2.5 capitalize text-ink-2">
                        {j.kind.replace(/_/g, " ")}
                      </td>
                      <td className="px-4 py-2.5">
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold capitalize ${STATE_PILL[j.state] ?? "bg-surface-2 text-mut"}`}
                        >
                          {j.state}
                        </span>
                      </td>
                      <td className="px-4 py-2.5">
                        {j.objectKey ? (
                          <span className="text-[12px] text-ink-2 break-all">
                            {j.objectKey}
                          </span>
                        ) : (
                          <span className="text-mut">—</span>
                        )}
                      </td>
                      <td className="px-4 py-2.5 text-mut tabular-nums">
                        {new Date(j.createdAt).toLocaleDateString("en-GB", {
                          timeZone: "Europe/London",
                        })}
                      </td>
                      <td className="px-4 py-2.5">
                        {j.state === "pending" && <ProcessExportDialog jobId={j.id} />}
                        {j.state === "completed" && j.objectKey && (
                          <CopySignedUrlButton jobId={j.id} />
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}

      {tab === "erasure" && (
        <div className="space-y-4">
          {erasureRequests.length === 0 ? (
            <div className="max-w-[600px] rounded-lg border border-dashed border-line bg-surface p-8 text-center shadow-soft">
              <p className="font-serif text-[1.05rem] font-semibold text-ink">
                No erasure requests yet
              </p>
              <p className="mt-1.5 text-[13px] text-mut">
                When a user submits a Right to be Forgotten request from /account/delete, it appears here for review.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto rounded-lg border border-line bg-surface shadow-soft">
              <table className="w-full text-[13.5px]">
                <thead>
                  <tr className="bg-leaf-900">
                    {["Ticket ID", "User", "Status", "Submitted", "Actions"].map((h) => (
                      <th
                        key={h}
                        className="px-4 py-3 text-left text-[11px] font-bold uppercase tracking-[0.08em] text-gold-300"
                      >
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {erasureRequests.map((req, i) => (
                    <tr
                      key={req.id}
                      className={`border-b border-line last:border-0 ${i % 2 === 1 ? "bg-surface-2" : "bg-surface"}`}
                    >
                      <td className="px-4 py-2.5 text-[12px] text-ink-2">{req.id}</td>
                      <td className="px-4 py-2.5">
                        <Link
                          href={`/admin/users/${req.userId}`}
                          className="font-medium text-leaf-700 hover:underline"
                        >
                          {req.userEmail}
                        </Link>
                      </td>
                      <td className="px-4 py-2.5">
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold capitalize ${
                            req.state === "resolved" || req.state === "closed"
                              ? "bg-mint text-mint-d"
                              : "bg-butter text-butter-d"
                          }`}
                        >
                          {req.state.replace(/_/g, " ")}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-[12px] text-mut" suppressHydrationWarning>
                        {new Date(req.createdAt).toLocaleDateString("en-GB", {
                          day: "numeric",
                          month: "short",
                          year: "numeric",
                          timeZone: "Europe/London",
                        })}
                      </td>
                      <td className="px-4 py-2.5">
                        <Link
                          href={`/admin/support/${req.id}`}
                          className="rounded-full border border-line-2 bg-surface-2 px-3 py-1 text-[12px] font-semibold text-ink-2 hover:border-leaf-500"
                        >
                          Review ticket
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
