"use client";

import * as React from "react";
import { Dialog } from "radix-ui";
import { X, ShieldCheck } from "lucide-react";

interface ReviewGuidelinesDialogProps {
  open: boolean;
  onClose: () => void;
}

const GUIDELINES = [
  "Be honest — share your genuine experience with this service.",
  "Be specific — mention what made the experience good or could be improved.",
  "Keep it relevant — your review should be about this booking only.",
  "No personal information — do not include phone numbers, email addresses, or home addresses.",
  "No promotional content — reviews are for customers, not for advertising.",
];

export function ReviewGuidelinesDialog({ open, onClose }: ReviewGuidelinesDialogProps) {
  return (
    <Dialog.Root open={open} onOpenChange={(v) => { if (!v) onClose(); }}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-leaf-950/55 backdrop-blur-xs" />
        <Dialog.Content className="fixed left-1/2 top-1/2 z-50 w-[min(480px,94vw)] -translate-x-1/2 -translate-y-1/2 rounded-lg border border-line bg-surface p-6 shadow-modal focus:outline-none">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2">
              <ShieldCheck className="size-5 shrink-0 text-leaf-600" aria-hidden />
              <Dialog.Title className="font-serif text-[1.1rem] font-semibold text-ink">
                Review guidelines
              </Dialog.Title>
            </div>
            <Dialog.Close asChild>
              <button
                type="button"
                className="rounded-full p-1 text-mut hover:text-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-gold-500"
                aria-label="Close"
              >
                <X className="size-4" />
              </button>
            </Dialog.Close>
          </div>

          <ul className="mt-4 space-y-3">
            {GUIDELINES.map((text, i) => (
              <li key={i} className="flex items-start gap-2.5 text-[13.5px] text-ink-2">
                <span className="mt-0.5 size-5 shrink-0 rounded-full bg-leaf-50 text-center text-[11px] font-bold leading-5 text-leaf-700">
                  {i + 1}
                </span>
                {text}
              </li>
            ))}
          </ul>

          <p className="mt-4 text-[12px] text-mut">
            Your review is checked before appearing publicly. Reviews that violate these guidelines
            may be hidden.
          </p>

          <button
            type="button"
            onClick={onClose}
            className="mt-5 w-full rounded-full bg-leaf-800 px-5 py-2.5 text-[14px] font-medium text-cream hover:bg-leaf-700 active:scale-[0.97]"
          >
            Got it
          </button>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
