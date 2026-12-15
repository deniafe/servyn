"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, Copy, ExternalLink, Loader2, Plus, RefreshCw } from "lucide-react";
import { z } from "zod/v4";
import { extractApiError } from "@/components/admin/admin-fetch";

export type SellerOnboardingMode = "open" | "invite_only" | "approval_only";

export interface VendorTargetStats {
  total: number;
  verified: number;
  active: number;
}

export interface CategoryMixItem {
  id: string;
  name: string;
  colorClass: string;
  total: number;
  active: number;
}

export interface InvitationRow {
  id: string;
  note: string | null;
  status: "pending" | "claimed" | "onboarded";
  url: string;
  expiresAt: string;
  claimedVendorName: string | null;
}

interface Props {
  vendors: VendorTargetStats;
  categoryMix: CategoryMixItem[];
  invitations: InvitationRow[];
  invitationTotal: number;
  sellerOnboardingMode: SellerOnboardingMode;
}

const InvitationCreateResponseSchema = z.object({
  ok: z.literal(true),
  data: z.object({
    id: z.string(),
    token: z.string(),
    url: z.string(),
    expiresAt: z.string(),
    note: z.string().nullable(),
  }),
});

const TARGET = 50;

const STATUS_PILL: Record<InvitationRow["status"], string> = {
  pending: "bg-butter text-butter-d",
  claimed: "bg-sky text-sky-d",
  onboarded: "bg-mint text-mint-d",
};

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = React.useState(false);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback: ignore
    }
  }

  return (
    <button
      onClick={handleCopy}
      title="Copy link"
      aria-label="Copy invitation link"
      className="inline-flex items-center gap-1 rounded-full border border-line-2 bg-surface-2 px-2.5 py-1 text-[12px] font-medium text-ink-2 hover:bg-surface hover:text-ink"
    >
      {copied ? (
        <>
          <Check className="size-3 text-leaf-600" />
          Copied
        </>
      ) : (
        <>
          <Copy className="size-3" />
          Copy
        </>
      )}
    </button>
  );
}

function InvitationGenerator({ onGenerated }: { onGenerated: (row: InvitationRow) => void }) {
  const [note, setNote] = React.useState("");
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  async function handleGenerate(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/v1/admin/invitations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ note: note.trim() || undefined }),
      });
      if (!res.ok) {
        const data: unknown = await res.json().catch(() => ({}));
        throw new Error(extractApiError(data, "Failed to generate invitation"));
      }
      const raw: unknown = await res.json();
      const parsed = InvitationCreateResponseSchema.safeParse(raw);
      if (!parsed.success) {
        throw new Error("Unexpected response from invitation endpoint");
      }
      onGenerated({
        id: parsed.data.data.id,
        note: parsed.data.data.note,
        status: "pending",
        url: parsed.data.data.url,
        expiresAt: parsed.data.data.expiresAt,
        claimedVendorName: null,
      });
      setNote("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-3">
      <form onSubmit={handleGenerate} className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <div className="flex-1">
          <label className="mb-1.5 block text-[12.5px] font-semibold text-ink-2">
            Note (optional)
          </label>
          <input
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            maxLength={500}
            placeholder="e.g. Manchester hair stylist cohort 1"
            className="w-full rounded-md border border-line-2 bg-surface-2 px-3 py-2 text-[13.5px] text-ink placeholder:text-mut focus:border-gold-500 focus:bg-surface focus:outline-none"
          />
        </div>
        <button
          type="submit"
          disabled={loading}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-leaf-900 px-4 py-2 text-[13px] font-medium text-cream hover:bg-leaf-800 disabled:opacity-50"
        >
          {loading ? (
            <Loader2 className="size-3.5 animate-spin" />
          ) : (
            <Plus className="size-3.5" strokeWidth={2} />
          )}
          Generate link
        </button>
      </form>
      {error && (
        <p className="rounded-md bg-blush px-3 py-2 text-[12.5px] text-blush-d">{error}</p>
      )}
    </div>
  );
}

const MODE_LABELS: Record<SellerOnboardingMode, { label: string; description: string }> = {
  open: {
    label: "Open",
    description: "Any active Servyn account can activate a product seller storefront.",
  },
  invite_only: {
    label: "Invite only",
    description: "Seller onboarding requires a valid, unclaimed invitation token.",
  },
  approval_only: {
    label: "Approval only",
    description: "Direct seller onboarding is paused; applications queue for admin review.",
  },
};

function SellerOnboardingToggle({ initialMode }: { initialMode: SellerOnboardingMode }) {
  const [mode, setMode] = React.useState<SellerOnboardingMode>(initialMode);
  const [saving, setSaving] = React.useState(false);
  const [saved, setSaved] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setSaved(false);
    setError(null);
    try {
      const res = await fetch("/api/v1/admin/fee-config", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sellerOnboardingMode: mode }),
      });
      if (!res.ok) {
        const data: unknown = await res.json().catch(() => ({}));
        throw new Error(extractApiError(data, "Failed to update seller onboarding mode"));
      }
      setSaved(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSave} className="space-y-3">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <div className="flex-1">
          <label
            htmlFor="seller-onboarding-mode"
            className="mb-1.5 block text-[12.5px] font-semibold text-ink-2"
          >
            Seller onboarding mode
          </label>
          <select
            id="seller-onboarding-mode"
            value={mode}
            onChange={(e) => {
              const val = e.target.value;
              if (val === "open" || val === "invite_only" || val === "approval_only") {
                setMode(val);
                setSaved(false);
              }
            }}
            className="w-full rounded-md border border-line-2 bg-surface-2 px-3 py-2 text-[13.5px] text-ink focus:border-gold-500 focus:bg-surface focus:outline-none"
          >
            {(["open", "invite_only", "approval_only"] as const).map((m) => (
              <option key={m} value={m}>
                {MODE_LABELS[m].label}
              </option>
            ))}
          </select>
        </div>
        <button
          type="submit"
          disabled={saving}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-leaf-900 px-4 py-2 text-[13px] font-medium text-cream hover:bg-leaf-800 disabled:opacity-50"
        >
          {saving && <Loader2 className="size-3.5 animate-spin" />}
          Save mode
        </button>
      </div>
      <p className="text-[12.5px] text-mut">{MODE_LABELS[mode].description}</p>
      {saved && (
        <p className="rounded-md bg-mint px-3 py-2 text-[12.5px] text-mint-d">
          Seller onboarding mode updated to {MODE_LABELS[mode].label}.
        </p>
      )}
      {error && (
        <p className="rounded-md bg-blush px-3 py-2 text-[12.5px] text-blush-d">{error}</p>
      )}
    </form>
  );
}

const PAGE_SIZE = 20;

export function AdminRecruitmentClient({
  vendors,
  categoryMix,
  invitations: initialInvitations,
  invitationTotal,
  sellerOnboardingMode,
}: Props) {
  const router = useRouter();
  const [addedInvitations, setAddedInvitations] = React.useState<InvitationRow[]>([]);
  const [statusFilter, setStatusFilter] = React.useState<"all" | InvitationRow["status"]>("all");
  const [page, setPage] = React.useState(0);
  const [isRefreshing, startRefresh] = React.useTransition();

  const unsyncedAdded = React.useMemo(
    () => addedInvitations.filter((a) => !initialInvitations.some((i) => i.id === a.id)),
    [addedInvitations, initialInvitations],
  );
  const invitations = React.useMemo(
    () => [...unsyncedAdded, ...initialInvitations],
    [unsyncedAdded, initialInvitations],
  );
  const totalCount = invitationTotal + unsyncedAdded.length;

  React.useEffect(() => {
    const onFocus = () => {
      router.refresh();
    };
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [router]);

  function handleRefresh() {
    startRefresh(() => {
      router.refresh();
    });
  }

  const activePct = Math.min(100, Math.round((vendors.active / TARGET) * 100));
  const verifiedPct = Math.min(100, Math.round((vendors.verified / TARGET) * 100));
  const onboardedPct = Math.min(100, Math.round((vendors.total / TARGET) * 100));

  const filtered = statusFilter === "all"
    ? invitations
    : invitations.filter((inv) => inv.status === statusFilter);

  const pageStart = page * PAGE_SIZE;
  const pageRows = filtered.slice(pageStart, pageStart + PAGE_SIZE);
  const totalPages = Math.ceil(filtered.length / PAGE_SIZE);

  function handleGenerated(row: InvitationRow) {
    setAddedInvitations((prev) => [row, ...prev]);
  }

  return (
    <div className="space-y-8">
      {/* ── 1. 50-Vendor Target ──────────────────────────────────────────── */}
      <section className="overflow-hidden rounded-[18px] border border-line bg-surface shadow-soft">
        <div className="bg-leaf-900 px-6 py-5">
          <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-gold-300">
            Manchester launch target
          </p>
          <div className="mt-2 flex items-baseline gap-3">
            <span className="font-serif text-[2rem] font-semibold text-cream">
              {vendors.active}
            </span>
            <span className="text-[1rem] font-semibold text-cream/60">/ {TARGET} active vendors</span>
          </div>
        </div>
        <div className="px-6 py-5">
          {/* Stacked progress bar */}
          <div className="relative h-3 w-full overflow-hidden rounded-full bg-leaf-50">
            {/* Onboarded (surface) */}
            <div
              className="absolute inset-y-0 left-0 rounded-full bg-leaf-200 transition-all duration-700"
              style={{ width: `${onboardedPct}%` }}
            />
            {/* Verified (gold) */}
            <div
              className="absolute inset-y-0 left-0 rounded-full bg-gold-400 transition-all duration-700"
              style={{ width: `${verifiedPct}%` }}
            />
            {/* Active (leaf-900) */}
            <div
              className="absolute inset-y-0 left-0 rounded-full bg-leaf-900 transition-all duration-700"
              style={{ width: `${activePct}%` }}
            />
          </div>
          <div className="mt-3 flex flex-wrap gap-4 text-[12.5px]">
            <span className="flex items-center gap-1.5">
              <span className="inline-block size-2.5 rounded-full bg-leaf-900" />
              <span className="font-semibold text-ink">{vendors.active}</span>
              <span className="text-mut">active</span>
            </span>
            <span className="flex items-center gap-1.5">
              <span className="inline-block size-2.5 rounded-full bg-gold-400" />
              <span className="font-semibold text-ink">{vendors.verified}</span>
              <span className="text-mut">verified</span>
            </span>
            <span className="flex items-center gap-1.5">
              <span className="inline-block size-2.5 rounded-full bg-leaf-200 border border-line" />
              <span className="font-semibold text-ink">{vendors.total}</span>
              <span className="text-mut">onboarded</span>
            </span>
          </div>
        </div>
      </section>

      {/* ── 2. Category-Mix Grid ─────────────────────────────────────────── */}
      {categoryMix.length > 0 && (
        <section>
          <h2 className="mb-4 font-serif text-[1.1rem] font-semibold text-ink">
            Category mix
          </h2>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {categoryMix.map((cat) => (
              <div
                key={cat.id}
                className="rounded-[14px] border border-line bg-surface p-4 shadow-soft"
              >
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${cat.colorClass}`}
                >
                  {cat.name}
                </span>
                <p className="mt-2 font-serif text-[1.4rem] font-semibold text-ink">
                  {cat.total}
                </p>
                <p className="text-[12px] text-mut">{cat.active} active</p>
                {cat.total < 3 && (
                  <span className="mt-1.5 inline-flex rounded-full bg-butter px-2 py-0.5 text-[11px] font-bold text-butter-d">
                    Needs vendors
                  </span>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* ── 3. Curated Seller Onboarding Mode ───────────────────────────── */}
      <section>
        <h2 className="mb-4 font-serif text-[1.1rem] font-semibold text-ink">
          Curated seller onboarding
        </h2>
        <div className="rounded-[14px] border border-line bg-surface p-5 shadow-soft">
          <SellerOnboardingToggle initialMode={sellerOnboardingMode} />
        </div>
      </section>

      {/* ── 4. Invitation Generator ──────────────────────────────────────── */}
      <section>
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 className="font-serif text-[1.1rem] font-semibold text-ink">
            Invitation links
          </h2>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={handleRefresh}
              disabled={isRefreshing}
              className="inline-flex items-center gap-1.5 rounded-full border border-line-2 bg-surface-2 px-3 py-1.5 text-[12px] font-medium text-ink-2 hover:bg-surface hover:text-ink disabled:opacity-50"
            >
              <RefreshCw className={`size-3.5 ${isRefreshing ? "animate-spin" : ""}`} />
              Refresh
            </button>
            <Link
              href="/admin/policy#fee-waivers"
              className="inline-flex items-center gap-1 text-[12.5px] font-semibold text-leaf-700 hover:underline"
            >
              Manage fee waivers
              <ExternalLink className="size-3" />
            </Link>
          </div>
        </div>

        <div className="rounded-[14px] border border-line bg-surface p-5 shadow-soft">
          <InvitationGenerator onGenerated={handleGenerated} />
        </div>
      </section>

      {/* ── 5. Invitation Table ──────────────────────────────────────────── */}
      {invitations.length > 0 && (
        <section>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              {(["all", "pending", "claimed", "onboarded"] as const).map((s) => (
                <button
                  key={s}
                  onClick={() => { setStatusFilter(s); setPage(0); }}
                  className={`rounded-full px-3 py-1 text-[12.5px] font-semibold capitalize transition-colors ${
                    statusFilter === s
                      ? "bg-leaf-900 text-cream"
                      : "border border-line-2 bg-surface-2 text-ink-2 hover:bg-surface hover:text-ink"
                  }`}
                >
                  {s}
                </button>
              ))}
            </div>
            <span className="text-[12.5px] text-mut tabular-nums">
              {totalCount} total invitation{totalCount !== 1 ? "s" : ""}
              {totalCount > invitations.length ? ` (showing latest ${invitations.length})` : ""}
            </span>
          </div>

          <div className="overflow-x-auto rounded-lg border border-line bg-surface shadow-soft">
            <table className="w-full text-[13.5px]">
              <thead>
                <tr className="bg-leaf-900">
                  {["Note", "Status", "Invitation URL", "Expires", "Claimed by"].map((h) => (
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
                {pageRows.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-[13px] text-mut">
                      No invitations match the &ldquo;{statusFilter}&rdquo; filter.
                    </td>
                  </tr>
                ) : (
                  pageRows.map((inv, i) => (
                    <tr
                      key={inv.id}
                      className={`border-b border-line last:border-0 ${i % 2 === 1 ? "bg-surface-2" : "bg-surface"}`}
                    >
                      <td className="px-4 py-2.5">
                        {inv.note ? (
                          <span className="text-[12.5px] text-ink">{inv.note}</span>
                        ) : (
                          <span className="text-[12px] italic text-mut">—</span>
                        )}
                      </td>
                      <td className="px-4 py-2.5">
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold capitalize ${STATUS_PILL[inv.status]}`}
                        >
                          {inv.status}
                        </span>
                      </td>
                      <td className="px-4 py-2.5">
                        <div className="flex items-center gap-2">
                          <span className="max-w-[200px] truncate text-[11.5px] text-mut">
                            {inv.url}
                          </span>
                          <CopyButton text={inv.url} />
                        </div>
                      </td>
                      <td className="px-4 py-2.5 text-mut tabular-nums">
                        {new Date(inv.expiresAt).toLocaleDateString("en-GB", {
                          timeZone: "Europe/London",
                        })}
                      </td>
                      <td className="px-4 py-2.5">
                        {inv.claimedVendorName ? (
                          <span className="text-[12.5px] text-ink">{inv.claimedVendorName}</span>
                        ) : (
                          <span className="text-mut">—</span>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="mt-3 flex items-center justify-between text-[12.5px] text-mut">
              <span>
                {pageStart + 1}–{Math.min(pageStart + PAGE_SIZE, filtered.length)} of {filtered.length}
              </span>
              <div className="flex gap-2">
                <button
                  disabled={page === 0}
                  onClick={() => setPage((p) => p - 1)}
                  className="rounded-full border border-line-2 bg-surface-2 px-3 py-1 font-medium text-ink-2 hover:bg-surface hover:text-ink disabled:opacity-40"
                >
                  Previous
                </button>
                <button
                  disabled={page >= totalPages - 1}
                  onClick={() => setPage((p) => p + 1)}
                  className="rounded-full border border-line-2 bg-surface-2 px-3 py-1 font-medium text-ink-2 hover:bg-surface hover:text-ink disabled:opacity-40"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
