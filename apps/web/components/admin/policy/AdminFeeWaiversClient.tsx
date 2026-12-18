"use client";

import * as React from "react";
import { Dialog } from "radix-ui";
import { useRouter } from "next/navigation";
import { Plus, X } from "lucide-react";
import { extractApiError } from "@/components/admin/admin-fetch";

export interface FeeWaiverRow {
  id: string;
  kind: string;
  vendorId: string | null;
  vendorName: string | null; // resolved from vendor_profiles join (AD-U34)
  startsOn: string; // ISO
  endsOn: string | null; // ISO
  feeOverridePctBps: number;
  promoCode: string | null;
}

interface Props {
  waivers: FeeWaiverRow[];
}

const KIND_PILL: Record<string, string> = {
  early_adopter: "bg-mint text-mint-d",
  promo: "bg-sky text-sky-d",
};

function AddWaiverDialog({ onSuccess }: { onSuccess: () => void }) {
  const [open, setOpen] = React.useState(false);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [form, setForm] = React.useState({
    kind: "promo" as "early_adopter" | "promo",
    vendorId: "",
    startsOn: new Date().toISOString().slice(0, 10),
    endsOn: "",
    feeOverridePctBps: 500,
    promoCode: "",
  });

  function handleChange<K extends keyof typeof form>(key: K, value: (typeof form)[K]) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/v1/admin/fee-waivers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind: form.kind,
          vendorId: form.vendorId || undefined,
          startsOn: form.startsOn,
          endsOn: form.endsOn || undefined,
          feeOverridePctBps: form.feeOverridePctBps,
          promoCode: form.promoCode || undefined,
        }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(extractApiError(data, "Request failed"));
      }
      setOpen(false);
      onSuccess();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setLoading(false);
    }
  }

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger asChild>
        <button className="inline-flex items-center gap-1.5 rounded-full bg-leaf-900 px-4 py-2 text-[13px] font-medium text-cream hover:bg-leaf-800">
          <Plus className="size-3.5" strokeWidth={2} />
          Add waiver
        </button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[240] bg-leaf-950/55 backdrop-blur-xs" />
        <Dialog.Content className="fixed left-1/2 top-1/2 z-[240] w-[min(500px,94vw)] -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-lg border border-line bg-surface p-6 shadow-modal">
          <div className="mb-5 flex items-start justify-between">
            <div>
              <Dialog.Title className="font-serif text-[1.1rem] font-semibold text-ink">
                Add fee waiver
              </Dialog.Title>
              <Dialog.Description className="mt-0.5 text-[13px] text-mut">
                Create a fee waiver for a vendor or platform-wide.
              </Dialog.Description>
            </div>
            <Dialog.Close asChild>
              <button className="ml-4 rounded-md p-1 text-mut hover:text-ink" aria-label="Close">
                <X className="size-4" />
              </button>
            </Dialog.Close>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {/* Kind */}
            <div>
              <label className="mb-1.5 block text-[12.5px] font-semibold text-ink-2">Kind</label>
              <select
                value={form.kind}
                onChange={(e) => handleChange("kind", e.target.value as "early_adopter" | "promo")}
                className="w-full rounded-md border border-line-2 bg-surface-2 px-3 py-2 text-[13.5px] text-ink focus:border-gold-500 focus:bg-surface focus:outline-none"
              >
                <option value="early_adopter">Early adopter</option>
                <option value="promo">Promo</option>
              </select>
            </div>

            {/* Vendor ID */}
            <div>
              <label className="mb-1.5 block text-[12.5px] font-semibold text-ink-2">
                Vendor ID (optional — leave blank for platform-wide)
              </label>
              <input
                type="text"
                value={form.vendorId}
                onChange={(e) => handleChange("vendorId", e.target.value)}
                placeholder="Vendor ULID"
                className="w-full rounded-md border border-line-2 bg-surface-2 px-3 py-2 text-[13.5px] text-ink focus:border-gold-500 focus:bg-surface focus:outline-none"
              />
            </div>

            {/* Dates */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1.5 block text-[12.5px] font-semibold text-ink-2">
                  Starts on
                </label>
                <input
                  type="date"
                  required
                  value={form.startsOn}
                  onChange={(e) => handleChange("startsOn", e.target.value)}
                  className="w-full rounded-md border border-line-2 bg-surface-2 px-3 py-2 text-[13.5px] text-ink focus:border-gold-500 focus:bg-surface focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-[12.5px] font-semibold text-ink-2">
                  Ends on (optional)
                </label>
                <input
                  type="date"
                  value={form.endsOn}
                  onChange={(e) => handleChange("endsOn", e.target.value)}
                  className="w-full rounded-md border border-line-2 bg-surface-2 px-3 py-2 text-[13.5px] text-ink focus:border-gold-500 focus:bg-surface focus:outline-none"
                />
              </div>
            </div>

            {/* Fee override */}
            <div>
              <label className="mb-1.5 block text-[12.5px] font-semibold text-ink-2">
                Fee override (basis points)
              </label>
              <div className="flex items-center gap-3">
                <input
                  type="number"
                  min={0}
                  max={10000}
                  step={1}
                  value={form.feeOverridePctBps}
                  onChange={(e) => handleChange("feeOverridePctBps", Number(e.target.value))}
                  className="w-32 rounded-md border border-line-2 bg-surface-2 px-3 py-2 text-[13.5px] text-ink focus:border-gold-500 focus:bg-surface focus:outline-none"
                />
                <span className="font-serif text-[1rem] font-semibold text-ink">
                  {(form.feeOverridePctBps / 100).toFixed(2)}%
                </span>
              </div>
            </div>

            {/* Promo code */}
            <div>
              <label className="mb-1.5 block text-[12.5px] font-semibold text-ink-2">
                Promo code (optional)
              </label>
              <input
                type="text"
                value={form.promoCode}
                onChange={(e) => handleChange("promoCode", e.target.value)}
                placeholder="LAUNCH10"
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
                className="rounded-full bg-leaf-900 px-4 py-2 text-[13px] font-medium text-cream hover:bg-leaf-800 disabled:opacity-50"
              >
                {loading ? "Creating…" : "Create waiver"}
              </button>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function RevokeWaiverDialog({ waiverId, onSuccess }: { waiverId: string; onSuccess: () => void }) {
  const [loading, setLoading] = React.useState(false);

  async function handleRevoke() {
    setLoading(true);
    try {
      await fetch(`/api/v1/admin/fee-waivers/${waiverId}`, { method: "DELETE" });
      onSuccess();
    } finally {
      setLoading(false);
    }
  }

  return (
    <button
      onClick={handleRevoke}
      disabled={loading}
      className="rounded-full bg-blush px-3 py-1 text-[12.5px] font-medium text-blush-d hover:opacity-90 disabled:opacity-50"
    >
      {loading ? "Revoking…" : "Revoke"}
    </button>
  );
}

export function AdminFeeWaiversClient({ waivers }: Props) {
  const router = useRouter();

  return (
    <div>
      <div className="mb-4 flex items-center justify-between">
        <p className="text-[13px] text-mut">
          {waivers.length === 0 ? "No active waivers." : `${waivers.length} active waiver${waivers.length !== 1 ? "s" : ""}`}
        </p>
        <AddWaiverDialog onSuccess={() => router.refresh()} />
      </div>

      {waivers.length === 0 ? (
        <div className="rounded-lg border border-dashed border-line bg-surface py-16 text-center shadow-soft">
          <p className="font-serif text-[1.1rem] font-semibold text-ink">No fee waivers</p>
          <p className="mt-1 text-[13.5px] text-mut">
            Add a waiver to reduce fees for specific vendors or platform-wide.
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-line bg-surface shadow-soft">
          <table className="w-full text-[13.5px]">
            <thead>
              <tr className="bg-leaf-900">
                {["Kind", "Vendor", "Override %", "Promo code", "Starts", "Ends", ""].map((h) => (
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
              {waivers.map((w, i) => (
                <tr
                  key={w.id}
                  className={`border-b border-line last:border-0 ${i % 2 === 1 ? "bg-surface-2" : "bg-surface"}`}
                >
                  <td className="px-4 py-2.5">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold capitalize ${KIND_PILL[w.kind] ?? "bg-surface-2 text-mut"}`}
                    >
                      {w.kind.replace(/_/g, " ")}
                    </span>
                  </td>
                  <td className="px-4 py-2.5">
                    {w.vendorName ? (
                      <span className="text-[12px] font-medium text-ink">{w.vendorName}</span>
                    ) : w.vendorId ? (
                      <span className="text-[12px] text-ink-2">
                        {w.vendorId.slice(0, 10)}…
                      </span>
                    ) : (
                      <span className="text-[12px] italic text-mut">Platform-wide</span>
                    )}
                  </td>
                  <td className="px-4 py-2.5 font-serif font-semibold text-leaf-800">
                    {(w.feeOverridePctBps / 100).toFixed(2)}%
                  </td>
                  <td className="px-4 py-2.5">
                    {w.promoCode ? (
                      <span className="text-[12px] text-ink">{w.promoCode}</span>
                    ) : (
                      <span className="text-mut">—</span>
                    )}
                  </td>
                  <td className="px-4 py-2.5 text-mut" suppressHydrationWarning>
                    {new Date(w.startsOn).toLocaleDateString("en-GB", {
                      timeZone: "Europe/London",
                    })}
                  </td>
                  <td className="px-4 py-2.5 text-mut" suppressHydrationWarning>
                    {w.endsOn ? (
                      new Date(w.endsOn).toLocaleDateString("en-GB", {
                        timeZone: "Europe/London",
                      })
                    ) : (
                      <span className="italic">Open-ended</span>
                    )}
                  </td>
                  <td className="px-4 py-2.5">
                    <RevokeWaiverDialog waiverId={w.id} onSuccess={() => router.refresh()} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
