"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import type { ProductDto } from "@servyn/shared";
import { cn } from "@/lib/utils";

interface Props {
  product: ProductDto;
}

type TransitionableStatus = "draft" | "active" | "paused";

function StatusPill({ status }: { status: ProductDto["listingStatus"] }) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-bold",
        status === "active" && "bg-mint text-mint-d",
        status === "paused" && "bg-sky text-sky-d",
        status === "draft" && "bg-butter text-butter-d",
        status === "deleted" && "bg-blush text-blush-d",
      )}
    >
      {status.charAt(0).toUpperCase() + status.slice(1)}
    </span>
  );
}

export function ProductStatusBar({ product }: Props) {
  const router = useRouter();
  const [optimisticStatus, setOptimisticStatus] = React.useState<TransitionableStatus | null>(null);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const listingStatus = optimisticStatus ?? product.listingStatus;

  async function changeStatus(status: TransitionableStatus) {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/v1/vendor/products/${product.id}/status`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      const json = (await res.json().catch(() => null)) as {
        ok: boolean;
        error?: { message?: string };
      } | null;
      if (!res.ok || !json?.ok) {
        setError(json?.error?.message ?? "Failed to change status.");
        return;
      }
      setOptimisticStatus(status);
      router.refresh();
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  if (listingStatus === "deleted") return null;

  return (
    <div className="flex flex-wrap items-center gap-3 rounded-[22px] border border-line bg-surface p-4 shadow-soft">
      <span className="text-xs font-semibold text-mut">Status:</span>
      <StatusPill status={listingStatus} />

      <div className="ml-auto flex flex-wrap gap-2">
        {listingStatus !== "active" && (
          <button
            type="button"
            disabled={loading}
            onClick={() => void changeStatus("active")}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-leaf-800 px-4 py-2 text-xs font-semibold text-cream hover:bg-leaf-700 disabled:opacity-60"
          >
            {loading ? "Saving…" : "Publish"}
          </button>
        )}
        {listingStatus === "active" && (
          <button
            type="button"
            disabled={loading}
            onClick={() => void changeStatus("paused")}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-line-2 px-4 py-2 text-xs font-semibold text-ink-2 hover:border-sky-d hover:bg-sky disabled:opacity-60"
          >
            {loading ? "Saving…" : "Pause listing"}
          </button>
        )}
        {listingStatus !== "draft" && (
          <button
            type="button"
            disabled={loading}
            onClick={() => void changeStatus("draft")}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-line-2 px-4 py-2 text-xs font-semibold text-mut hover:border-line hover:bg-surface-2 disabled:opacity-60"
          >
            {loading ? "Saving…" : "Move to draft"}
          </button>
        )}
      </div>

      {error && <p className="w-full text-[11px] text-danger">{error}</p>}
    </div>
  );
}
