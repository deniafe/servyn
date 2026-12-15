"use client";

import * as React from "react";
import { Dialog } from "radix-ui";

export interface ReportOrBlockDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  vendorName: string;
}

/**
 * Generic report / block surface (page inventory §4.5).
 * Dispute-opening ("report a problem" with protected payment) arrives in U16.
 */
export function ReportOrBlockDialog({
  open,
  onOpenChange,
  vendorName,
}: ReportOrBlockDialogProps) {
  const [reason, setReason] = React.useState("");
  const [submitted, setSubmitted] = React.useState(false);

  const [prevOpen, setPrevOpen] = React.useState(open);
  if (open !== prevOpen) {
    setPrevOpen(open);
    if (open) {
      setReason("");
      setSubmitted(false);
    }
  }

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[195] bg-leaf-950/55 backdrop-blur-xs" />
        <Dialog.Content className="fixed left-1/2 top-1/2 z-[200] w-[min(460px,94vw)] -translate-x-1/2 -translate-y-1/2 rounded-lg border border-line bg-surface p-6 shadow-modal outline-none">
          <Dialog.Title className="font-serif text-[1.25rem] font-semibold leading-tight text-ink">
            Report {vendorName}
          </Dialog.Title>
          {submitted ? (
            <>
              <p className="mt-3 text-[13.5px] leading-[1.6] text-ink-2">
                Thank you. Our trust and safety team reviews every report. For urgent support,
                contact us via the{" "}
                <a href="/contact" className="font-medium text-leaf-700 underline">
                  contact page
                </a>
                .
              </p>
              <div className="mt-5 flex justify-end">
                <Dialog.Close className="rounded-full bg-leaf-800 px-5 py-2.5 text-[13.5px] font-semibold text-cream">
                  Done
                </Dialog.Close>
              </div>
            </>
          ) : (
            <>
              <p className="mt-2 text-[13px] leading-[1.55] text-mut">
                Share a concern about this provider&apos;s listing or conduct.
              </p>
              <textarea
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                rows={4}
                maxLength={1000}
                placeholder="Describe what happened…"
                className="mt-3 w-full rounded-sm border border-line-2 bg-surface-2 px-3 py-2.5 text-[14px] text-ink outline-none focus:border-gold-500 focus:bg-surface"
              />
              <div className="mt-5 flex justify-end gap-3">
                <Dialog.Close className="rounded-full border border-line-2 bg-surface-2 px-5 py-2.5 text-[13.5px] font-medium text-ink-2">
                  Cancel
                </Dialog.Close>
                <button
                  type="button"
                  disabled={reason.trim().length < 5}
                  onClick={() => setSubmitted(true)}
                  className="rounded-full bg-leaf-800 px-5 py-2.5 text-[13.5px] font-semibold text-cream disabled:opacity-50"
                >
                  Submit report
                </button>
              </div>
            </>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
