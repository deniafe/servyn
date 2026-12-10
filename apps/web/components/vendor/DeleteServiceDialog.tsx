"use client";

import * as React from "react";
import { Trash2 } from "lucide-react";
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

interface DeleteServiceDialogProps {
  serviceId: string;
  serviceTitle: string;
  onDeleted?: () => void;
  children?: React.ReactNode;
}

export function DeleteServiceDialog({
  serviceId,
  serviceTitle,
  onDeleted,
  children,
}: DeleteServiceDialogProps) {
  const [open, setOpen] = React.useState(false);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  async function handleDelete() {
    setLoading(true);
    setError(null);
    try {
      const result = await setServiceStatusAction(serviceId, "deleted");
      if (!result.ok) {
        setError(result.error.message);
        return;
      }
      setOpen(false);
      onDeleted?.();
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
            className="flex items-center gap-2 rounded-full border border-line-2 bg-surface-2 px-3 py-1.5 text-[12.5px] font-semibold text-danger transition-colors hover:border-danger hover:bg-blush"
          >
            <Trash2 className="size-3.5" strokeWidth={1.75} aria-hidden="true" />
            Delete
          </button>
        )}
      </DialogTrigger>
      <DialogContent className="max-w-md rounded-lg border border-line bg-surface shadow-modal">
        <DialogHeader>
          <DialogTitle className="font-serif text-[18px] font-semibold text-ink">
            Delete service?
          </DialogTitle>
          <DialogDescription className="mt-1 text-[14px] leading-[1.6] text-ink-2">
            <strong className="font-semibold text-ink">{serviceTitle}</strong> will be permanently
            removed from your profile and from search results. Existing bookings are unaffected.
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
          <button
            type="button"
            onClick={handleDelete}
            disabled={loading}
            className="flex-1 rounded-full bg-danger px-4 py-2.5 text-[13.5px] font-semibold text-cream transition-opacity hover:opacity-90 disabled:opacity-50"
          >
            {loading ? "Deleting…" : "Delete service"}
          </button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
