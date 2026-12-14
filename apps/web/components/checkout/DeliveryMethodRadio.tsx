"use client";
import { Truck, Zap } from "lucide-react";
import type { DeliveryMethod } from "@servyn/shared";
import {
  STANDARD_DELIVERY_FEE_MINOR,
  EXPRESS_DELIVERY_FEE_MINOR,
  FREE_DELIVERY_THRESHOLD_MINOR,
  STANDARD_DELIVERY_DAYS,
  EXPRESS_DELIVERY_DAYS,
} from "@/lib/delivery";
import { formatPence } from "@/lib/format-pence";

interface Props {
  value: DeliveryMethod;
  onChange: (v: DeliveryMethod) => void;
  subtotalMinor: number;
}

export function DeliveryMethodRadio({ value, onChange, subtotalMinor }: Props) {
  const standardFree = subtotalMinor >= FREE_DELIVERY_THRESHOLD_MINOR;

  const options: Array<{
    id: DeliveryMethod;
    icon: React.ReactNode;
    label: string;
    days: string;
    fee: string;
  }> = [
    {
      id: "standard",
      icon: <Truck className="size-4.5" aria-hidden="true" />,
      label: "Standard delivery",
      days: `${STANDARD_DELIVERY_DAYS} days`,
      fee: standardFree ? "Free" : formatPence(STANDARD_DELIVERY_FEE_MINOR),
    },
    {
      id: "express",
      icon: <Zap className="size-4.5" aria-hidden="true" />,
      label: "Express delivery",
      days: `${EXPRESS_DELIVERY_DAYS} days`,
      fee: formatPence(EXPRESS_DELIVERY_FEE_MINOR),
    },
  ];

  return (
    <div className="flex flex-col gap-2.5" role="radiogroup" aria-label="Delivery method">
      {options.map((opt) => {
        const checked = value === opt.id;
        return (
          <label
            key={opt.id}
            className={`flex cursor-pointer items-center gap-3.5 rounded-lg border p-3.5 transition-colors ${
              checked
                ? "border-gold-500 bg-gold-50 shadow-soft"
                : "border-line bg-surface hover:border-line-2"
            }`}
          >
            <input
              type="radio"
              name="delivery-method"
              value={opt.id}
              checked={checked}
              onChange={() => onChange(opt.id)}
              className="sr-only"
            />
            <span
              className={`flex size-9 shrink-0 items-center justify-center rounded-full ${
                checked ? "bg-leaf-100 text-leaf-800" : "bg-surface-2 text-ink-2"
              }`}
            >
              {opt.icon}
            </span>
            <div className="flex-1">
              <p className="text-[13.5px] font-semibold text-ink">{opt.label}</p>
              <p className="text-[12px] text-mut">Estimated {opt.days}</p>
            </div>
            <span
              className={`font-serif text-[15px] font-bold tabular-nums ${
                opt.fee === "Free" ? "text-leaf-700" : "text-ink"
              }`}
            >
              {opt.fee}
            </span>
          </label>
        );
      })}
    </div>
  );
}
