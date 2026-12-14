"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { extractApiError } from "@/components/admin/admin-fetch";

interface Props {
  feeConfig: { model: string; pctBps: number } | null;
}

export function AdminFeeConfigForm({ feeConfig }: Props) {
  const router = useRouter();
  const [model, setModel] = React.useState<"on_top" | "taken_out">(
    (feeConfig?.model as "on_top" | "taken_out") ?? "on_top",
  );
  const [pctBps, setPctBps] = React.useState(feeConfig?.pctBps ?? 1000);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [saved, setSaved] = React.useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setSaved(false);
    try {
      const res = await fetch("/api/v1/admin/fee-config", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ model, pctBps }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(extractApiError(data, "Request failed"));
      }
      setSaved(true);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setLoading(false);
    }
  }

  const displayPct = (pctBps / 100).toFixed(2);

  return (
    <div className="max-w-[500px] rounded-lg border border-line bg-surface p-6 shadow-soft">
      <form onSubmit={handleSubmit} className="space-y-5">
        {/* Fee model */}
        <div>
          <label className="mb-2 block text-[12.5px] font-semibold text-ink-2">
            Fee model
          </label>
          <div className="space-y-2">
            {(["on_top", "taken_out"] as const).map((m) => (
              <label
                key={m}
                className="flex cursor-pointer items-start gap-3 rounded-md border border-line-2 px-4 py-3 hover:bg-surface-2"
              >
                <input
                  type="radio"
                  name="model"
                  value={m}
                  checked={model === m}
                  onChange={() => setModel(m)}
                  className="mt-0.5 accent-leaf-700"
                />
                <div>
                  <p className="text-[13.5px] font-semibold text-ink capitalize">
                    {m.replace(/_/g, " ")}
                  </p>
                  <p className="text-[12.5px] text-mut">
                    {m === "on_top"
                      ? "Platform fee is added on top of the vendor's price."
                      : "Platform fee is deducted from the vendor's payout."}
                  </p>
                </div>
              </label>
            ))}
          </div>
        </div>

        {/* BPS input */}
        <div>
          <label
            htmlFor="pctBps"
            className="mb-1.5 block text-[12.5px] font-semibold text-ink-2"
          >
            Platform fee (basis points)
          </label>
          <div className="flex items-center gap-3">
            <input
              id="pctBps"
              type="number"
              min={0}
              max={10000}
              step={1}
              value={pctBps}
              onChange={(e) => setPctBps(Number(e.target.value))}
              className="w-32 rounded-md border border-line-2 bg-surface-2 px-3 py-2 text-[13.5px] text-ink focus:border-gold-500 focus:bg-surface focus:outline-none"
            />
            <span className="font-serif text-[1.1rem] font-semibold text-ink">
              {displayPct}%
            </span>
          </div>
          <p className="mt-1 text-[12px] text-mut">100 bps = 1%</p>
        </div>

        {/* Warning */}
        <div className="rounded-md border border-butter bg-butter/30 px-4 py-3">
          <p className="text-[12.5px] font-semibold text-butter-d">
            Changing fees does not retroactively affect existing bookings.
          </p>
          <p className="mt-0.5 text-[12px] text-butter-d">
            The new fee will apply only to bookings created after this change.
          </p>
        </div>

        {error && (
          <p className="rounded-md bg-blush px-3 py-2 text-[12.5px] text-blush-d">{error}</p>
        )}
        {saved && (
          <p className="rounded-md bg-mint px-3 py-2 text-[12.5px] text-mint-d">
            Fee configuration saved.
          </p>
        )}

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={loading}
            className="rounded-full bg-leaf-900 px-5 py-2 text-[13px] font-medium text-cream hover:bg-leaf-800 disabled:opacity-50"
          >
            {loading ? "Saving…" : "Save fee config"}
          </button>
        </div>
      </form>
    </div>
  );
}
