"use client";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { AlertTriangle } from "lucide-react";
import type { StockConflictItem } from "@servyn/shared";

interface Props {
  open: boolean;
  items: StockConflictItem[];
  onRemoveAndContinue: () => void;
  onBackToBasket: () => void;
}

export function OutOfStockDialog({ open, items, onRemoveAndContinue, onBackToBasket }: Props) {
  return (
    <Dialog open={open}>
      <DialogContent className="max-w-[460px] rounded-xl border border-line bg-surface p-6 shadow-modal">
        <DialogHeader>
          <div className="mb-3 flex size-10 items-center justify-center rounded-full bg-blush text-danger">
            <AlertTriangle className="size-5" aria-hidden="true" />
          </div>
          <DialogTitle className="font-serif text-[18px] font-semibold text-ink">
            Some items are unavailable
          </DialogTitle>
        </DialogHeader>

        <p className="mt-1 text-[13.5px] text-mut">
          The following items can&apos;t be ordered at the requested quantity:
        </p>

        <ul className="mt-3 flex flex-col gap-2">
          {items.map((item) => (
            <li
              key={item.productId}
              className="flex items-center justify-between rounded-md border border-line bg-surface-2 px-3 py-2 text-[13px]"
            >
              <span className="font-medium text-ink">{item.title}</span>
              <span className="text-mut tabular-nums">
                {item.available === 0 ? (
                  <span className="text-danger">Out of stock</span>
                ) : (
                  `${item.available} available (you requested ${item.requested})`
                )}
              </span>
            </li>
          ))}
        </ul>

        <div className="mt-5 flex flex-col gap-2.5">
          <button
            type="button"
            onClick={onRemoveAndContinue}
            className="w-full rounded-full bg-linear-to-b from-grad-gold-1 to-grad-gold-2 py-3 text-[13.5px] font-bold text-gold-ink shadow-gold"
          >
            Remove affected items &amp; continue
          </button>
          <button
            type="button"
            onClick={onBackToBasket}
            className="w-full rounded-full border border-line-2 py-3 text-[13.5px] font-semibold text-ink hover:border-leaf-500"
          >
            Back to basket
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
