"use client";

import { Dialog } from 'radix-ui';
import { Download, X } from "lucide-react";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  exportJobId: string;
  format: "csv" | "pdf";
}

export function ExportReadyDialog({ open, onOpenChange, exportJobId, format }: Props) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-leaf-950/55 backdrop-blur-xs" />
        <Dialog.Content className="fixed left-1/2 top-1/2 z-50 w-[min(420px,94vw)] -translate-x-1/2 -translate-y-1/2 rounded-lg border border-line bg-surface p-6 shadow-modal">
          <div className="mb-5 flex items-start justify-between gap-2">
            <Dialog.Title className="font-serif text-[1.1rem] font-semibold text-ink">
              Export ready
            </Dialog.Title>
            <Dialog.Close className="rounded-full p-1 text-mut hover:text-ink">
              <X className="size-4" />
            </Dialog.Close>
          </div>

          <div className="mb-5 flex items-start gap-3 rounded-md border border-leaf-200 bg-leaf-50 px-3.5 py-3">
            <Download className="mt-0.5 size-4.5 shrink-0 text-leaf-600" aria-hidden="true" />
            <div className="text-[13px] leading-[1.6] text-ink-2">
              <p>Your {format.toUpperCase()} export is ready to download.</p>
              <p className="mt-1 text-[12px] text-mut">
                These are downloadable records you can share with your accountant. The download link
                expires in 15 minutes.
              </p>
            </div>
          </div>

          <div className="flex gap-2">
            <Dialog.Close className="flex-1 cursor-pointer rounded-full border border-line-2 bg-surface-2 px-4 py-2.5 text-[13px] font-semibold text-ink-2 hover:border-leaf-500">
              Close
            </Dialog.Close>
            <a
              href={`/api/v1/vendor/exports/${exportJobId}/download`}
              className="flex flex-1 cursor-pointer items-center justify-center gap-2 rounded-full bg-linear-to-b from-grad-gold-1 to-grad-gold-2 px-4 py-2.5 text-[13px] font-semibold text-gold-ink shadow-gold hover:brightness-105"
              onClick={() => onOpenChange(false)}
            >
              <Download className="size-3.5" />
              Download {format.toUpperCase()}
            </a>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}


