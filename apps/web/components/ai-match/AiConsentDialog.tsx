"use client";

import * as React from "react";
import Link from "next/link";
import { Sparkles, ShieldCheck } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export interface AiConsentDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onAcceptAiMatch: () => Promise<void> | void;
  onUseClassicSearch: () => void;
}

export function AiConsentDialog({
  open,
  onOpenChange,
  onAcceptAiMatch,
  onUseClassicSearch,
}: AiConsentDialogProps) {
  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  async function handleAccept() {
    setSubmitting(true);
    setError(null);
    try {
      await onAcceptAiMatch();
    } catch {
      setError("Could not save your AI Match preference right now. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) setError(null);
        onOpenChange(next);
      }}
    >
      <DialogContent className="rounded-lg border border-line bg-surface p-6 shadow-modal sm:max-w-lg">
        <DialogHeader>
          <div className="flex items-center gap-2 text-gold-600">
            <Sparkles className="size-4" aria-hidden="true" />
            <span className="text-[11px] font-bold uppercase tracking-[0.14em]">
              AI Match Disclosure
            </span>
          </div>
          <DialogTitle className="mt-1 font-serif text-xl font-semibold text-ink">
            Before we use AI to find your match
          </DialogTitle>
          <DialogDescription className="text-sm leading-relaxed text-ink-2">
            When you use AI Match, your plain-English request is sent to an AI provider (OpenAI or
            Anthropic) to understand what service you need. Only public listing fields (service
            title, category, area, price, and rating) are used for matching — never your personal
            details, contact info, or payment data.
          </DialogDescription>
        </DialogHeader>

        <div className="rounded-md border border-gold-200 bg-linear-to-r from-gold-50 to-leaf-50 p-3.5 text-xs text-ink-2">
          <div className="flex items-start gap-2">
            <ShieldCheck className="mt-0.5 size-4 shrink-0 text-leaf-700" aria-hidden="true" />
            <div>
              <p className="font-semibold text-ink">Grounded in public data only</p>
              <p className="mt-0.5 text-mut">
                You can switch to classic keyword search at any time.{" "}
                <Link
                  href="/ai-match/how-it-works"
                  className="font-semibold text-leaf-700 underline hover:text-leaf-800"
                >
                  Full details →
                </Link>
              </p>
            </div>
          </div>
        </div>

        {error ? (
          <p role="alert" className="rounded-md bg-blush px-3.5 py-2.5 text-xs font-medium text-blush-d">
            {error}
          </p>
        ) : null}

        <DialogFooter className="gap-2 sm:justify-between">
          <button
            type="button"
            onClick={onUseClassicSearch}
            disabled={submitting}
            className="inline-flex cursor-pointer items-center justify-center rounded-full border-[1.5px] border-line-2 bg-surface px-4 py-2 text-xs font-semibold text-ink-2 transition-colors hover:border-leaf-500 hover:bg-leaf-50 hover:text-leaf-700 disabled:opacity-50"
          >
            Use classic search instead
          </button>
          <button
            type="button"
            onClick={() => void handleAccept()}
            disabled={submitting}
            className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-full bg-linear-to-b from-grad-gold-1 to-grad-gold-2 px-5 py-2.5 text-xs font-semibold text-gold-ink shadow-gold transition-all hover:brightness-105 active:scale-[0.97] disabled:opacity-50"
          >
            <Sparkles className="size-3.5" aria-hidden="true" />
            <span>{submitting ? "Saving..." : "Use AI Match"}</span>
          </button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
