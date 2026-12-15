"use client";

import * as React from "react";
import { Dialog } from "radix-ui";
import { X } from "lucide-react";
import { ProtectedPaymentPopover } from "./ProtectedPaymentPopover";

export interface BreakdownLine {
  readonly label: string;
  readonly minor: number;
}

export interface PriceBreakdownSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  serviceTitle: string;
  servicePriceMinor: number;
  addOnLines: ReadonlyArray<BreakdownLine>;
  feeLabel: string;
  feeMinor: number;
  feeModel: "on_top" | "taken_out";
  totalMinor: number;
}

function pence(minor: number): string {
  return `£${(minor / 100).toFixed(2)}`;
}

/**
 * Price breakdown (page inventory §4.2): service price, each add-on line,
 * the Servyn fee per fee_model, and the total. All numbers come from
 * computeFee-driven props — never inline fee math (AD-07).
 */
export function PriceBreakdownSheet({
  open,
  onOpenChange,
  serviceTitle,
  servicePriceMinor,
  addOnLines,
  feeLabel,
  feeMinor,
  feeModel,
  totalMinor,
}: PriceBreakdownSheetProps) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[195] bg-leaf-950/55 backdrop-blur-xs" />
        <Dialog.Content className="fixed right-0 top-0 z-[200] h-full w-[min(430px,94vw)] overflow-y-auto rounded-l-lg border-l border-line bg-surface p-6 shadow-drawer outline-none">
          <div className="flex items-start justify-between">
            <Dialog.Title className="font-serif text-[1.35rem] font-semibold leading-tight text-ink">
              Price breakdown
            </Dialog.Title>
            <Dialog.Close className="rounded-full p-1.5 text-mut hover:bg-surface-2">
              <X className="size-4" aria-hidden />
              <span className="sr-only">Close</span>
            </Dialog.Close>
          </div>

          <div className="mt-5 space-y-2.5">
            <div className="flex items-baseline justify-between text-[14px]">
              <span className="font-medium text-ink">
                {serviceTitle}
              </span>
              <span className="font-serif text-[15px] font-semibold text-ink">
                {pence(servicePriceMinor)}
              </span>
            </div>
            {addOnLines.map((line) => (
              <div
                key={line.label}
                className="flex items-baseline justify-between border-b border-line pb-2.5 text-[13px]"
              >
                <span className="text-ink-2">{line.label}</span>
                <span className="text-ink">{pence(line.minor)}</span>
              </div>
            ))}
            <div className="flex items-baseline justify-between text-[13px]">
              <span className="text-ink-2">{feeLabel}</span>
              <span className="text-ink">
                {feeModel === "on_top" ? pence(feeMinor) : "Included"}
              </span>
            </div>
          </div>

          <div className="mt-5 flex items-baseline justify-between rounded-md bg-leaf-900 p-4">
            <span className="text-[13px] font-semibold text-cream">
              {feeModel === "on_top" ? "You pay (total)" : "You pay"}
            </span>
            <span className="font-serif text-[1.4rem] font-semibold text-gold-300">
              {pence(totalMinor)}
            </span>
          </div>

          <div className="mt-4">
            <ProtectedPaymentPopover />
          </div>

          <p className="mt-3 text-[12px] leading-[1.5] text-mut">
            Your money is held by Servyn (protected payment) and released to the
            vendor after the service is complete.
          </p>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
