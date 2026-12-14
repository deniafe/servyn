"use client";

import * as React from "react";
import { Dialog } from "radix-ui";
import { Star, X } from "lucide-react";

export interface EarlyAdopterWaiver {
  feeOverrideBps: number;
  startsOn: string; // ISO
  endsOn: string | null; // ISO or null = until further notice
}

interface Props {
  waiver: EarlyAdopterWaiver;
  trigger: React.ReactNode;
}

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Europe/London",
  });
}

export function EarlyAdopterStatusDialog({ waiver, trigger }: Props) {
  const [open, setOpen] = React.useState(false);
  const feePercent = (waiver.feeOverrideBps / 100).toFixed(2);

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger asChild>{trigger}</Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[240] bg-leaf-950/55 backdrop-blur-xs" />
        <Dialog.Content className="fixed left-1/2 top-1/2 z-[240] w-[min(480px,94vw)] -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-[18px] border border-line bg-surface p-6 shadow-modal">
          <div className="mb-5 flex items-start justify-between">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-mint px-2.5 py-0.5 text-[12px] font-bold text-mint-d">
                <Star className="size-3.5 fill-leaf-600 text-leaf-600" />
                Early adopter
              </span>
              <Dialog.Title className="mt-3 font-serif text-[1.2rem] font-semibold text-ink">
                Your early-adopter status
              </Dialog.Title>
            </div>
            <Dialog.Close asChild>
              <button
                className="ml-4 mt-1 rounded-md p-1 text-mut hover:text-ink"
                aria-label="Close"
              >
                <X className="size-4" />
              </button>
            </Dialog.Close>
          </div>

          {/* Fee line */}
          <div className="rounded-[12px] border border-line bg-surface-2 px-4 py-3">
            <p className="text-[12.5px] font-semibold uppercase tracking-[0.1em] text-mut">
              Platform fee during this period
            </p>
            <p className="mt-1 font-serif text-[1.6rem] font-semibold text-leaf-800">
              {feePercent}%
            </p>
            <p className="text-[12px] text-mut">
              Added on top of your price at checkout
            </p>
          </div>

          {/* Period */}
          <div className="mt-4 rounded-[12px] border border-line bg-surface-2 px-4 py-3">
            <p className="text-[12.5px] font-semibold uppercase tracking-[0.1em] text-mut">
              Period
            </p>
            <p className="mt-1 text-[13.5px] font-semibold text-ink">
              {formatDate(waiver.startsOn)}
              {" "}
              <span className="text-mut">→</span>
              {" "}
              {waiver.endsOn ? formatDate(waiver.endsOn) : (
                <span className="italic text-leaf-700">Until further notice</span>
              )}
            </p>
          </div>

          {/* Explainer */}
          <p className="mt-5 text-[13.5px] leading-relaxed text-ink-2">
            When this period ends, the standard{" "}
            <span className="font-semibold text-ink">10% protected-payment fee</span> applies —
            added on top of your price at checkout. You will receive at least{" "}
            <span className="font-semibold text-ink">30 days&rsquo; notice</span> by email before
            any change takes effect.
          </p>

          <div className="mt-6 flex justify-end">
            <Dialog.Close asChild>
              <button className="rounded-full bg-linear-to-b from-grad-gold-1 to-grad-gold-2 px-6 py-2.5 text-[13.5px] font-semibold text-gold-ink shadow-gold hover:brightness-105">
                Got it
              </button>
            </Dialog.Close>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
