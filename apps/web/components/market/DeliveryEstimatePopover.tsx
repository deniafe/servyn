"use client";
import * as React from "react";
import { Truck } from "lucide-react";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";

export interface DeliveryEstimatePopoverProps {
  slug: string;
}

interface EstimateResult {
  resolvable: boolean;
  dispatchDays: number | null;
  deliveryNote: string | null;
}

/** Postcode delivery estimate for a product listing (U24). */
export function DeliveryEstimatePopover({ slug }: DeliveryEstimatePopoverProps) {
  const [open, setOpen] = React.useState(false);
  const [postcode, setPostcode] = React.useState("");
  const [result, setResult] = React.useState<EstimateResult | null>(null);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  async function handleResolve(e: React.FormEvent) {
    e.preventDefault();
    if (loading) return;
    setLoading(true);
    setError(null);
    setResult(null);
    try {
      const res = await fetch(
        `/api/v1/products/${encodeURIComponent(slug)}/delivery-estimate?postcode=${encodeURIComponent(postcode.trim())}`,
      );
      const json = (await res.json().catch(() => null)) as {
        ok?: boolean;
        data?: EstimateResult;
      } | null;
      if (!res.ok || !json?.ok || !json.data) {
        setError("We couldn't check that postcode right now.");
        return;
      }
      setResult(json.data);
    } catch {
      setError("Network error — please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-semibold text-leaf-700 underline-offset-4 hover:underline"
        >
          <Truck className="size-3.5" aria-hidden="true" />
          Check delivery to your postcode
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-72 rounded-[18px] border border-line bg-surface p-4 text-ink shadow-modal">
        <form onSubmit={(e) => void handleResolve(e)} className="space-y-2.5">
          <label htmlFor="delivery-postcode" className="block text-xs font-semibold text-ink-2">
            UK postcode
          </label>
          <input
            id="delivery-postcode"
            value={postcode}
            onChange={(e) => setPostcode(e.target.value)}
            placeholder="M14 5FP"
            className="w-full rounded-sm border border-line-2 bg-surface-2 px-3 py-2 text-sm text-ink placeholder:text-mut focus:border-gold-500 focus:bg-surface focus:outline-none"
          />
          <button
            type="submit"
            disabled={loading}
            className="inline-flex w-full cursor-pointer items-center justify-center rounded-full bg-leaf-800 px-4 py-2 text-xs font-semibold text-cream hover:bg-leaf-700 disabled:opacity-60"
          >
            {loading ? "Checking…" : "Check delivery"}
          </button>
        </form>
        {error && <p className="mt-2 text-[11.5px] text-danger">{error}</p>}
        {result && (
          <div className="mt-3 space-y-1 text-[12.5px] text-ink-2">
            {result.resolvable ? (
              <p>
                We deliver to your area
                {result.dispatchDays ? ` — sellers typically dispatch within ${result.dispatchDays} working day${result.dispatchDays === 1 ? "" : "s"}.` : "."}
              </p>
            ) : (
              <p className="text-mut">
                We couldn&apos;t resolve that postcode — check it and try again.
              </p>
            )}
            {result.deliveryNote && <p className="text-mut">{result.deliveryNote}</p>}
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}
