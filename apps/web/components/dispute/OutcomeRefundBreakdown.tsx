"use client";

import * as React from "react";
import { ReceiptText } from "lucide-react";
import { RefundBreakdownSheet } from "./RefundBreakdownSheet";

interface Props {
  amountMinor: number;
  vendorShareMinor: number;
  platformFeeMinor: number;
  feeModel: "on_top" | "taken_out";
  outcome: "vendor_favour" | "customer_favour" | "partial";
  refundMinor: number;
  transferMinor: number;
}

/**
 * U16 outcome page trigger for `RefundBreakdownSheet` — the page itself is a
 * server component, so this thin client wrapper owns the dialog open state.
 */
export function OutcomeRefundBreakdown({
  amountMinor,
  vendorShareMinor,
  platformFeeMinor,
  feeModel,
  outcome,
  refundMinor,
  transferMinor,
}: Props) {
  const [open, setOpen] = React.useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex items-center gap-1.5 text-[13.5px] font-medium text-leaf-700 hover:underline"
      >
        <ReceiptText className="size-4" aria-hidden="true" />
        See full refund breakdown
      </button>
      <RefundBreakdownSheet
        open={open}
        onOpenChange={setOpen}
        amountMinor={amountMinor}
        vendorShareMinor={vendorShareMinor}
        platformFeeMinor={platformFeeMinor}
        feeModel={feeModel}
        outcome={outcome}
        refundMinor={refundMinor}
        transferMinor={transferMinor}
      />
    </>
  );
}
