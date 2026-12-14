"use client";

import * as React from "react";
import { Dialog } from "radix-ui";
import { SignOutButton } from "@clerk/nextjs";
import { ShieldCheck } from "lucide-react";
import { z } from "zod/v4";

const ApiErrorSchema = z.object({
  error: z
    .object({
      message: z.string().min(1),
    })
    .optional(),
});

export interface PolicyAcceptanceDialogProps {
  policyVersionId: string;
  versionLabel: string;
  effectiveFrom: string; // ISO string
  onAccepted: () => void;
}

/**
 * PolicyAcceptanceDialog (U31)
 * Shown when the signed-in user has not yet accepted the latest policy version
 * that requires re-acceptance. The user must accept or sign out — no dismiss.
 */
export function PolicyAcceptanceDialog({
  policyVersionId,
  versionLabel,
  effectiveFrom,
  onAccepted,
}: PolicyAcceptanceDialogProps) {
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const effectiveDateLabel = React.useMemo(() => {
    try {
      return new Date(effectiveFrom).toLocaleDateString("en-GB", {
        day: "numeric",
        month: "long",
        year: "numeric",
        timeZone: "Europe/London",
      });
    } catch {
      return effectiveFrom;
    }
  }, [effectiveFrom]);

  async function handleAccept() {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/v1/policy/accept", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ policyVersionId }),
      });
      if (!res.ok) {
        const data: unknown = await res.json().catch(() => ({}));
        const parsedErr = ApiErrorSchema.safeParse(data);
        const msg =
          parsedErr.success && parsedErr.data.error?.message
            ? parsedErr.data.error.message
            : "Something went wrong. Please try again.";
        throw new Error(msg);
      }
      onAccepted();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <Dialog.Root open>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[240] bg-leaf-950/55 backdrop-blur-xs" />
        <Dialog.Content
          className="fixed left-1/2 top-1/2 z-[240] w-[min(480px,94vw)] -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-lg border border-line bg-surface p-6 shadow-modal"
          onInteractOutside={(e) => e.preventDefault()}
          onEscapeKeyDown={(e) => e.preventDefault()}
          aria-describedby="policy-dialog-desc"
        >
          {/* Icon */}
          <div className="mb-4 flex size-11 items-center justify-center rounded-full bg-gold-100">
            <ShieldCheck className="size-5 text-gold-600" strokeWidth={1.75} />
          </div>

          <Dialog.Title className="font-serif text-[1.2rem] font-semibold text-ink">
            We&rsquo;ve updated our policies
          </Dialog.Title>

          <p id="policy-dialog-desc" className="mt-2 text-[13.5px] leading-relaxed text-ink-2">
            Our cancellation and refund policies have been updated{" "}
            <span className="font-medium text-ink" suppressHydrationWarning>
              ({versionLabel}, effective {effectiveDateLabel})
            </span>
            . Please review and accept to continue using Servyn.
          </p>

          <p className="mt-3 text-[13px] text-mut">
            By accepting, you agree to our updated{" "}
            <a
              href="/terms"
              target="_blank"
              rel="noopener noreferrer"
              className="text-leaf-600 underline underline-offset-2 hover:text-leaf-700"
            >
              Terms of Service
            </a>{" "}
            and{" "}
            <a
              href="/privacy"
              target="_blank"
              rel="noopener noreferrer"
              className="text-leaf-600 underline underline-offset-2 hover:text-leaf-700"
            >
              Privacy Policy
            </a>
            .
          </p>

          {error && (
            <p className="mt-3 rounded-md bg-blush px-3 py-2 text-[12.5px] text-blush-d">
              {error}
            </p>
          )}

          <div className="mt-5 flex flex-col gap-2">
            <button
              type="button"
              onClick={handleAccept}
              disabled={loading}
              className="w-full rounded-full bg-linear-to-b from-grad-gold-1 to-grad-gold-2 px-5 py-2.5 text-[14px] font-semibold text-gold-ink shadow-gold active:scale-[0.97] disabled:opacity-50"
            >
              {loading ? "Saving…" : "Accept and continue"}
            </button>

            <SignOutButton redirectUrl="/sign-in">
              <button
                type="button"
                className="w-full rounded-full border border-line-2 bg-surface-2 px-5 py-2.5 text-[13px] font-medium text-ink-2 hover:bg-surface hover:text-ink"
              >
                Sign out
              </button>
            </SignOutButton>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
