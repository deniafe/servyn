"use client";

import * as React from "react";
import { Dialog } from "radix-ui";
import { useRouter } from "next/navigation";
import { X, Sparkles } from "lucide-react";
import { extractApiError } from "@/components/admin/admin-fetch";

interface ListingTriage {
  riskLevel: "low" | "medium" | "high";
  recommendedAction: "approve" | "request_edits" | "hide_or_reject";
  flags: string[];
  explanation: string;
  draftReason: string;
}

const RISK_PILL: Record<ListingTriage["riskLevel"], string> = {
  low: "bg-mint text-mint-d",
  medium: "bg-butter text-butter-d",
  high: "bg-blush text-blush-d",
};

export interface FlaggedListing {
  id: string;
  kind: "service" | "product";
  title: string;
  vendorName: string;
  listingStatus: string;
  createdAt: string;
}

interface Props {
  listings: FlaggedListing[];
}

function ListingActionDialog({
  listing,
  action,
  label,
  description,
  triggerClass,
}: {
  listing: FlaggedListing;
  action: "remove" | "edit_requested";
  label: string;
  description: string;
  triggerClass: string;
}) {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [reason, setReason] = React.useState("");
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/v1/admin/listings/${listing.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, kind: listing.kind, reason }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(extractApiError(data, "Request failed"));
      }
      setOpen(false);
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
        <button className={triggerClass}>{label}</button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[240] bg-leaf-950/55 backdrop-blur-xs" />
        <Dialog.Content className="fixed left-1/2 top-1/2 z-[240] w-[min(460px,94vw)] -translate-x-1/2 -translate-y-1/2 rounded-lg border border-line bg-surface p-6 shadow-modal">
          <div className="mb-5 flex items-start justify-between">
            <div>
              <Dialog.Title className="font-serif text-[1.1rem] font-semibold text-ink">
                {label}
              </Dialog.Title>
              <Dialog.Description className="mt-0.5 text-[13px] text-mut">
                {description}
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
                Reason
              </label>
              <textarea
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                rows={3}
                required
                placeholder="Describe why this action is being taken…"
                className="w-full rounded-md border border-line-2 bg-surface-2 px-3 py-2 text-[13.5px] text-ink focus:border-gold-500 focus:bg-surface focus:outline-none"
              />
            </div>

            {error && (
              <p className="rounded-md bg-blush px-3 py-2 text-[12.5px] text-blush-d">{error}</p>
            )}

            <div className="flex justify-end gap-2 pt-1">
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
                disabled={loading}
                className={`rounded-full px-4 py-2 text-[13px] font-medium disabled:opacity-50 ${
                  action === "remove"
                    ? "bg-blush text-blush-d hover:opacity-90"
                    : "bg-leaf-800 text-cream hover:bg-leaf-700"
                }`}
              >
                {loading ? "Saving…" : "Confirm"}
              </button>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

export function AdminListingsModerationClient({ listings }: Props) {
  const [triageLoading, setTriageLoading] = React.useState<string | null>(null);
  const [triageError, setTriageError] = React.useState<string | null>(null);
  const [triageMap, setTriageMap] = React.useState<Record<string, ListingTriage>>({});
  const [copiedId, setCopiedId] = React.useState<string | null>(null);

  async function handleCopyDraftReason(id: string, reason: string) {
    try {
      await navigator.clipboard.writeText(reason);
      setCopiedId(id);
      setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 2000);
    } catch {
      setTriageError("Could not copy draft reason to clipboard.");
    }
  }

  async function runAiTriage(item: FlaggedListing) {
    setTriageLoading(item.id);
    setTriageError(null);
    try {
      const res = await fetch("/api/v1/admin/ai/moderation-triage", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind: item.kind, id: item.id }),
      });
      const json = (await res.json()) as {
        ok: boolean;
        data?: ListingTriage;
        error?: { message?: string };
      };
      if (!res.ok || !json.ok || !json.data) {
        throw new Error(extractApiError(json, "AI triage failed."));
      }
      const data = json.data;
      setTriageMap((prev) => ({ ...prev, [item.id]: data }));
    } catch (err) {
      setTriageError(err instanceof Error ? err.message : "AI triage failed.");
    } finally {
      setTriageLoading(null);
    }
  }

  if (listings.length === 0) {
    return (
      <div className="rounded-lg border border-dashed border-line bg-surface py-16 text-center shadow-soft">
        <p className="font-serif text-[1.1rem] font-semibold text-ink">No flagged listings</p>
        <p className="mt-1 text-[13.5px] text-mut">All listings are within policy.</p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {triageError && (
        <p className="rounded-md bg-blush px-3 py-2 text-[12.5px] text-blush-d" role="alert">
          {triageError}
        </p>
      )}
      <div className="overflow-hidden rounded-lg border border-line bg-surface shadow-soft">
      <table className="w-full text-[13.5px]">
        <thead>
          <tr className="bg-leaf-900">
            {["Title", "Type", "Vendor", "Status", "Date flagged", "Actions"].map((h) => (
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
          {listings.map((item, i) => (
            <React.Fragment key={item.id}>
              <tr
                className={`border-b border-line last:border-0 ${i % 2 === 1 ? "bg-surface-2" : "bg-surface"}`}
              >
                <td className="px-4 py-3 font-medium text-ink">{item.title}</td>
                <td className="px-4 py-3">
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold ${
                      item.kind === "service" ? "bg-sky text-sky-d" : "bg-butter text-butter-d"
                    }`}
                  >
                    {item.kind === "service" ? "Service" : "Product"}
                  </span>
                </td>
                <td className="px-4 py-3 text-ink-2">{item.vendorName}</td>
                <td className="px-4 py-3">
                  <span className="rounded-full bg-blush px-2.5 py-0.5 text-[11.5px] font-semibold text-blush-d capitalize">
                    {item.listingStatus.replace(/_/g, " ")}
                  </span>
                </td>
                <td className="px-4 py-3 text-mut" suppressHydrationWarning>
                  {new Date(item.createdAt).toLocaleDateString("en-GB", {
                    timeZone: "Europe/London",
                  })}
                </td>
                <td className="px-4 py-3">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      disabled={triageLoading === item.id}
                      onClick={() => void runAiTriage(item)}
                      className="inline-flex items-center gap-1 rounded-full border border-line-2 bg-surface-2 px-3 py-1 text-[12.5px] font-medium text-ink-2 hover:bg-surface hover:text-ink disabled:opacity-50"
                    >
                      <Sparkles className="size-3.5 text-gold-600" aria-hidden />
                      {triageLoading === item.id ? "Triaging…" : "AI Triage"}
                    </button>
                    <ListingActionDialog
                      listing={item}
                      action="remove"
                      label="Remove"
                      description={`This will remove "${item.title}" from the platform. The vendor will be notified.`}
                      triggerClass="rounded-full bg-blush px-3 py-1 text-[12.5px] font-medium text-blush-d hover:opacity-90"
                    />
                    <ListingActionDialog
                      listing={item}
                      action="edit_requested"
                      label="Request edit"
                      description={`This will ask the vendor to edit "${item.title}". The listing will be marked for editing.`}
                      triggerClass="rounded-full border border-line-2 bg-surface-2 px-3 py-1 text-[12.5px] font-medium text-ink-2 hover:bg-surface hover:text-ink"
                    />
                  </div>
                </td>
              </tr>
              {triageMap[item.id] && (
                <tr className="border-b border-line bg-surface-2">
                  <td colSpan={6} className="px-4 py-3 text-[12.5px]">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[11px] font-bold uppercase ${RISK_PILL[triageMap[item.id]!.riskLevel]}`}
                      >
                        {triageMap[item.id]!.riskLevel} risk
                      </span>
                      <span className="font-semibold text-ink">
                        Suggest: {triageMap[item.id]!.recommendedAction.replace(/_/g, " ")}
                      </span>
                      {triageMap[item.id]!.flags.map((flag, idx) => (
                        <span
                          key={idx}
                          className="rounded-full bg-surface px-2 py-0.5 text-[11px] text-mut"
                        >
                          {flag}
                        </span>
                      ))}
                      <span className="text-ink-2">{triageMap[item.id]!.explanation}</span>
                      <span className="text-mut">
                        Draft reason: &ldquo;{triageMap[item.id]!.draftReason}&rdquo;
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          void handleCopyDraftReason(item.id, triageMap[item.id]!.draftReason)
                        }
                        className="shrink-0 rounded-full border border-line-2 bg-surface px-2.5 py-0.5 text-[11px] font-medium text-ink-2 hover:text-ink"
                      >
                        {copiedId === item.id ? "Copied" : "Copy reason"}
                      </button>
                    </div>
                  </td>
                </tr>
              )}
            </React.Fragment>
          ))}
        </tbody>
      </table>
      </div>
    </div>
  );
}
