"use client";

import * as React from "react";
import { Dialog } from "radix-ui";
import { Receipt } from "lucide-react";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  amountMinor: number;
  vendorShareMinor: number;
  platformFeeMinor: number;
  outcome: "vendor_favour" | "customer_favour" | "partial";
  refundMinor: number;
  transferMinor: number;
  feeModel: "on_top" | "taken_out";
}

function pence(minor: number): string {
  return `£${(minor / 100).toFixed(2)}`;
}

export function RefundBreakdownSheet({
  open,
  onOpenChange,
  amountMinor,
  vendorShareMinor,
  platformFeeMinor,
  outcome,
  refundMinor,
  transferMinor,
  feeModel,
}: Props) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-leaf-950/55 backdrop-blur-xs" />
        <Dialog.Content className="fixed bottom-0 left-0 right-0 z-50 rounded-t-2xl border-t border-line bg-surface p-6 shadow-drawer outline-none sm:fixed sm:left-auto sm:right-0 sm:top-0 sm:h-full sm:w-[min(420px,94vw)] sm:rounded-l-2xl sm:rounded-tr-none sm:border-l sm:border-t-0">
          <div className="flex items-center gap-2.5">
            <Receipt className="size-5 text-leaf-600" aria-hidden="true" />
            <Dialog.Title className="font-serif text-[1.1rem] font-semibold text-ink">
              Refund breakdown
            </Dialog.Title>
          </div>

          <div className="mt-5 space-y-3">
            <div className="rounded-lg border border-line bg-surface-2 p-4 space-y-2.5 text-[13.5px]">
              <p className="text-[12px] font-semibold uppercase tracking-wide text-mut">
                Original payment
              </p>
              <div className="flex justify-between">
                <span className="text-ink-2">Amount charged</span>
                <span className="font-medium text-ink">{pence(amountMinor)}</span>
              </div>
              {feeModel === "on_top" && (
                <div className="flex justify-between">
                  <span className="text-ink-2">Incl. Servyn fee</span>
                  <span className="text-ink-2">{pence(platformFeeMinor)}</span>
                </div>
              )}
              {feeModel === "taken_out" && (
                <div className="flex justify-between">
                  <span className="text-ink-2">Vendor share (after fee)</span>
                  <span className="text-ink-2">{pence(vendorShareMinor)}</span>
                </div>
              )}
            </div>

            <div className="rounded-lg border border-line bg-surface-2 p-4 space-y-2.5 text-[13.5px]">
              <p className="text-[12px] font-semibold uppercase tracking-wide text-mut">
                Dispute outcome
              </p>

              {outcome === "vendor_favour" && (
                <>
                  <div className="flex justify-between">
                    <span className="text-ink-2">Refund to customer</span>
                    <span className="font-medium text-ink">{pence(0)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-ink-2">Released to vendor</span>
                    <span className="font-medium text-ink">{pence(transferMinor)}</span>
                  </div>
                  <div className="flex justify-between text-mut">
                    <span>Servyn fee retained</span>
                    <span>{pence(platformFeeMinor)}</span>
                  </div>
                </>
              )}

              {outcome === "customer_favour" && (
                <>
                  <div className="flex justify-between">
                    <span className="text-ink-2">Refund to customer</span>
                    <span className="font-serif font-semibold text-ink text-[1rem]">{pence(refundMinor)}</span>
                  </div>
                  <div className="flex justify-between text-mut">
                    <span>Released to vendor</span>
                    <span>{pence(0)}</span>
                  </div>
                </>
              )}

              {outcome === "partial" && (
                <>
                  <div className="flex justify-between">
                    <span className="text-ink-2">Refund to customer</span>
                    <span className="font-serif font-semibold text-ink text-[1rem]">{pence(refundMinor)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-ink-2">Released to vendor</span>
                    <span className="font-medium text-ink">{pence(transferMinor)}</span>
                  </div>
                  {platformFeeMinor > 0 && (
                    <div className="flex justify-between text-mut">
                      <span>Servyn fee retained</span>
                      <span>{pence(platformFeeMinor)}</span>
                    </div>
                  )}
                </>
              )}
            </div>

            <p className="text-[12.5px] text-mut">
              Refunds appear on your original payment method within 5–10 business days. Payouts
              reach the vendor on Stripe&apos;s standard schedule.
            </p>
          </div>

          <div className="mt-6 flex justify-end">
            <Dialog.Close className="rounded-full bg-leaf-800 px-5 py-2.5 text-[13.5px] font-semibold text-cream hover:bg-leaf-700 active:scale-[0.97]">
              Close
            </Dialog.Close>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
