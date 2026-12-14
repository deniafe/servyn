"use client";

import * as React from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { ShieldCheck } from "lucide-react";

interface ParentalConsentDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  vendorName: string;
  onConfirm: (consentGivenAt: string) => void;
}

export function ParentalConsentDialog({
  open,
  onOpenChange,
  vendorName,
  onConfirm,
}: ParentalConsentDialogProps) {
  function handleConfirm() {
    onConfirm(new Date().toISOString());
    onOpenChange(false);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[480px]">
        <DialogHeader>
          <div className="mb-3 flex size-10 items-center justify-center rounded-full bg-leaf-50">
            <ShieldCheck className="size-5 text-leaf-700" aria-hidden="true" />
          </div>
          <DialogTitle className="font-serif text-[1.2rem]">
            Confirm child care consent
          </DialogTitle>
          <DialogDescription className="text-[13.5px] leading-[1.6] text-ink-2">
            By continuing, you confirm that you are the parent or legal guardian of the children
            named, and you give consent for <strong>{vendorName}</strong> to provide care as
            described in this booking.
          </DialogDescription>
        </DialogHeader>

        <div className="rounded-md border border-leaf-200 bg-leaf-50 px-3.5 py-3 text-[12.5px] leading-[1.6] text-ink-2">
          Servyn verifies the provider&apos;s government-issued ID and current DBS certificate.
          Servyn does not supervise care, conduct interviews, certify suitability, or make any
          guarantee about care quality. You remain responsible for your own assessment of the
          provider.
        </div>

        <DialogFooter className="mt-2 flex-col gap-2 sm:flex-row">
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            className="rounded-full border border-line-2 bg-surface-2 px-5 py-2.5 text-[13.5px] font-medium text-ink-2 hover:border-leaf-500 active:scale-[0.97]"
          >
            Go back
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            className="rounded-full bg-linear-to-b from-grad-gold-1 to-grad-gold-2 px-6 py-2.5 text-[13.5px] font-semibold text-gold-ink shadow-gold active:scale-[0.97]"
          >
            Confirm and continue
          </button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
