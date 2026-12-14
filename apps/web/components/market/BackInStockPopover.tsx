"use client";
import * as React from "react";
import { BellRing, Check } from "lucide-react";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { toast } from "@/lib/toast";

export interface BackInStockPopoverProps {
  slug: string;
  title: string;
}

type CaptureState = "idle" | "submitting" | "done";

/** Back-in-stock email capture for out-of-stock products (U24). */
export function BackInStockPopover({ slug, title }: BackInStockPopoverProps) {
  const [open, setOpen] = React.useState(false);
  const [email, setEmail] = React.useState("");
  const [state, setState] = React.useState<CaptureState>("idle");

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (state === "submitting") return;
    setState("submitting");
    try {
      const res = await fetch(`/api/v1/products/${encodeURIComponent(slug)}/stock-alerts`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const json = (await res.json().catch(() => null)) as {
        ok?: boolean;
        error?: { message?: string };
      } | null;
      if (!res.ok || !json?.ok) {
        toast(json?.error?.message ?? "We couldn't save that alert. Please try again.");
        setState("idle");
        return;
      }
      setState("done");
      toast("We'll email you as soon as this is back in stock.");
    } catch {
      toast("Network error — please try again.");
      setState("idle");
    }
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-full border border-line-2 bg-surface-2 px-5 py-3 text-xs font-semibold text-ink hover:border-leaf-600"
        >
          <BellRing className="size-4 text-leaf-700" aria-hidden="true" />
          <span>Notify me when it&apos;s back</span>
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-72 rounded-[18px] border border-line bg-surface p-4 text-ink shadow-modal">
        {state === "done" ? (
          <p className="flex items-center gap-2 text-[13px] font-semibold text-leaf-700">
            <Check className="size-4" aria-hidden="true" />
            Alert saved for {title}.
          </p>
        ) : (
          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-2.5">
            <label htmlFor="back-in-stock-email" className="block text-xs font-semibold text-ink-2">
              Email me when {title} is back in stock
            </label>
            <input
              id="back-in-stock-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="w-full rounded-sm border border-line-2 bg-surface-2 px-3 py-2 text-sm text-ink placeholder:text-mut focus:border-gold-500 focus:bg-surface focus:outline-none"
            />
            <button
              type="submit"
              disabled={state === "submitting"}
              className="inline-flex w-full cursor-pointer items-center justify-center rounded-full bg-leaf-800 px-4 py-2 text-xs font-semibold text-cream hover:bg-leaf-700 disabled:opacity-60"
            >
              {state === "submitting" ? "Saving…" : "Save alert"}
            </button>
          </form>
        )}
      </PopoverContent>
    </Popover>
  );
}
