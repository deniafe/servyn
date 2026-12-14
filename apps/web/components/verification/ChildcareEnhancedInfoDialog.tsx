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

interface ChildcareEnhancedInfoDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onContinue: () => void;
  onChooseDifferent: () => void;
}

export function ChildcareEnhancedInfoDialog({
  open,
  onOpenChange,
  onContinue,
  onChooseDifferent,
}: ChildcareEnhancedInfoDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[500px]">
        <DialogHeader>
          <div className="mb-3 flex size-10 items-center justify-center rounded-full bg-leaf-50">
            <ShieldCheck className="size-5 text-leaf-700" aria-hidden="true" />
          </div>
          <DialogTitle className="font-serif text-[1.2rem]">
            Childcare — enhanced verification required
          </DialogTitle>
          <DialogDescription className="text-[13.5px] leading-[1.6] text-ink-2">
            This category requires enhanced verification before you can accept bookings.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-2 rounded-md border border-line-2 bg-surface-2 p-4">
          <p className="text-[12.5px] font-semibold text-ink">
            In addition to identity and business documents, you&apos;ll need to provide:
          </p>
          <ul className="mt-1 space-y-1.5 text-[12.5px] text-ink-2">
            <li className="flex items-start gap-2">
              <span className="mt-0.5 size-1.5 shrink-0 rounded-full bg-leaf-700" />
              Current enhanced DBS certificate (Disclosure and Barring Service)
            </li>
            <li className="flex items-start gap-2">
              <span className="mt-0.5 size-1.5 shrink-0 rounded-full bg-leaf-700" />
              Proof of relevant qualification (e.g. Level 3 Childcare, CACHE diploma)
            </li>
            <li className="flex items-start gap-2">
              <span className="mt-0.5 size-1.5 shrink-0 rounded-full bg-leaf-700" />
              Two professional references
            </li>
            <li className="flex items-start gap-2">
              <span className="mt-0.5 size-1.5 shrink-0 rounded-full bg-leaf-700" />
              Acceptance of Servyn&apos;s safeguarding policy
            </li>
          </ul>
        </div>

        <p className="text-[11.5px] text-mut">
          Servyn verifies that documents are valid and current. Servyn does not supervise care,
          certify suitability, or guarantee outcomes.
        </p>

        <DialogFooter className="mt-2 flex-col gap-2 sm:flex-row">
          <button
            type="button"
            onClick={onChooseDifferent}
            className="rounded-full border border-line-2 bg-surface-2 px-5 py-2.5 text-[13.5px] font-medium text-ink-2 hover:border-leaf-500 active:scale-[0.97]"
          >
            Choose a different category
          </button>
          <button
            type="button"
            onClick={onContinue}
            className="rounded-full bg-linear-to-b from-grad-gold-1 to-grad-gold-2 px-6 py-2.5 text-[13.5px] font-semibold text-gold-ink shadow-gold active:scale-[0.97]"
          >
            Continue with this category
          </button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
