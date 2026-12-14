import Link from "next/link";
import { LogIn } from "lucide-react";

/**
 * Inline sign-in nudge for guest users viewing the cart page.
 * Not a blocking modal — just a card below the page heading.
 */
export function CartSignInPrompt() {
  return (
    <div className="mb-5 flex items-center gap-4 rounded-lg border border-line bg-surface p-4 shadow-soft">
      <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-leaf-50 text-leaf-700">
        <LogIn className="size-5" aria-hidden="true" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-[13.5px] font-semibold text-ink">
          Sign in to save your basket and get faster checkout
        </p>
        <p className="mt-0.5 text-[12px] text-mut">
          Your basket is saved in this browser session only.
        </p>
      </div>
      <Link
        href="/sign-in?returnTo=/cart"
        className="shrink-0 rounded-full border border-line-2 bg-surface px-4 py-2 text-[13px] font-semibold text-ink transition-colors hover:border-leaf-500 hover:text-leaf-800"
      >
        Sign in
      </Link>
    </div>
  );
}
