"use client";

import * as React from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { setServiceStatusAction } from "@/app/(vendor)/vendor/actions";

interface PublishStatusDialogProps {
  serviceId: string;
  serviceTitle: string;
  currentStatus: "draft" | "active" | "paused";
  onStatusChanged?: (newStatus: "draft" | "active" | "paused") => void;
  children?: React.ReactNode;
}

export function PublishStatusDialog({
  serviceId,
  serviceTitle,
  currentStatus,
  onStatusChanged,
  children,
}: PublishStatusDialogProps) {
  const [open, setOpen] = React.useState(false);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const targetStatus: "active" | "paused" = currentStatus === "active" ? "paused" : "active";

  const config = {
    active: {
      label: "Publish service",
      description: `${serviceTitle} will appear in search results and on your profile. Customers will be able to book or enquire.`,
      cta: "Publish",
      ctaClass:
        "flex-1 rounded-full bg-linear-to-b from-grad-gold-1 to-grad-gold-2 px-4 py-2.5 text-[13.5px] font-semibold text-gold-ink shadow-gold transition-opacity hover:opacity-90 disabled:opacity-50",
    },
    paused: {
      label: "Pause service",
      description: `${serviceTitle} will be hidden from search and your profile. Existing confirmed bookings are unaffected.`,
      cta: "Pause listing",
      ctaClass:
        "flex-1 rounded-full border border-line-2 bg-surface-2 px-4 py-2.5 text-[13.5px] font-semibold text-ink-2 transition-colors hover:bg-surface disabled:opacity-50",
    },
  } as const;

  const c = config[targetStatus];

  async function handleConfirm() {
    setLoading(true);
    setError(null);
    try {
      const result = await setServiceStatusAction(serviceId, targetStatus);
      if (!result.ok) {
        setError(result.error.message);
        return;
      }
      setOpen(false);
      onStatusChanged?.(targetStatus);
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {children ?? (
          <button
            type="button"
            className="rounded-full border border-line-2 bg-surface-2 px-3 py-1.5 text-[12.5px] font-semibold text-ink-2 transition-colors hover:bg-surface"
          >
            {currentStatus === "active" ? "Pause listing" : "Publish"}
          </button>
        )}
      </DialogTrigger>
      <DialogContent className="max-w-md rounded-lg border border-line bg-surface shadow-modal">
        <DialogHeader>
          <DialogTitle className="font-serif text-[18px] font-semibold text-ink">
            {c.label}
          </DialogTitle>
          <DialogDescription className="mt-1 text-[14px] leading-[1.6] text-ink-2">
            {c.description}
          </DialogDescription>
        </DialogHeader>

        {error && (
          <p className="rounded-md bg-blush px-3 py-2 text-[13px] font-medium text-blush-d">
            {error}
          </p>
        )}

        <DialogFooter className="flex gap-2">
          <button
            type="button"
            onClick={() => setOpen(false)}
            disabled={loading}
            className="flex-1 rounded-full border border-line-2 bg-surface px-4 py-2.5 text-[13.5px] font-semibold text-ink-2 transition-colors hover:bg-surface-2 disabled:opacity-50"
          >
            Cancel
          </button>
          <button type="button" onClick={handleConfirm} disabled={loading} className={c.ctaClass}>
            {loading ? "Saving…" : c.cta}
          </button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
