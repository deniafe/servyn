"use client";

import * as React from "react";
import Link from "next/link";
import { Heart } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export interface SignInPromptDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /**
   * Where to redirect after sign-in. Typically the current vendor profile URL.
   * Defaults to "/services" if omitted.
   */
  redirectUrl?: string;
}

/**
 * Shown when an unauthenticated user clicks the heart / save button on a vendor
 * profile or community favourites card (page inventory §1.7 "sign-in prompt when
 * saving or booking while signed out").
 */
export function SignInPromptDialog({
  open,
  onOpenChange,
  redirectUrl = "/services",
}: SignInPromptDialogProps) {
  const signInHref = `/sign-in?redirect_url=${encodeURIComponent(redirectUrl)}`;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm rounded-[18px] border border-line bg-surface p-6 shadow-modal">
        <DialogHeader>
          <div className="mb-4 flex size-12 items-center justify-center rounded-full bg-gold-100">
            <Heart className="size-5 fill-gold-500 text-gold-500" aria-hidden="true" />
          </div>
          <DialogTitle className="font-serif text-[1.2rem] font-semibold text-ink">
            Sign in to save vendors
          </DialogTitle>
          <DialogDescription className="mt-1 text-[13.5px] text-ink-2">
            Create a free account to save your favourite vendors and book them in one tap.
          </DialogDescription>
        </DialogHeader>

        <div className="mt-5 flex flex-col gap-3">
          <Link
            href={signInHref}
            onClick={() => onOpenChange(false)}
            className="flex w-full items-center justify-center rounded-full bg-linear-to-b from-grad-gold-1 to-grad-gold-2 px-5 py-2.5 text-[14px] font-semibold text-gold-ink shadow-gold active:scale-[0.97]"
          >
            Sign in
          </Link>
          <Link
            href={`/sign-up?redirect_url=${encodeURIComponent(redirectUrl)}`}
            onClick={() => onOpenChange(false)}
            className="flex w-full items-center justify-center rounded-full border border-line-2 bg-surface-2 px-5 py-2.5 text-[14px] font-semibold text-ink-2 hover:border-gold-400 active:scale-[0.97]"
          >
            Create a free account
          </Link>
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            className="text-[13px] text-mut hover:text-ink"
          >
            Maybe later
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
