"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useClerk } from "@clerk/nextjs";
import { ShieldAlert } from "lucide-react";

/** Shown on /admin-login when a signed-in, non-admin user lands there. */
export function AdminLoginDenied() {
  const router = useRouter();
  const { signOut } = useClerk();
  const [signingOut, setSigningOut] = React.useState(false);

  async function handleSignOut() {
    setSigningOut(true);
    try {
      await signOut();
    } catch {
      // Fall through to refresh /admin-login
    } finally {
      router.replace("/admin-login");
      router.refresh();
    }
  }

  return (
    <div className="space-y-4 text-center">
      <span className="mx-auto inline-flex size-12 items-center justify-center rounded-full bg-blush text-blush-d">
        <ShieldAlert className="size-6" aria-hidden="true" />
      </span>
      <p className="text-sm text-ink-2">
        This account does not have administrator access. Sign out and use an administrator
        account instead.
      </p>
      <button
        type="button"
        disabled={signingOut}
        onClick={() => void handleSignOut()}
        className="inline-flex cursor-pointer items-center justify-center rounded-full bg-leaf-800 px-5 py-2.5 text-sm font-semibold text-cream transition-colors hover:bg-leaf-700 disabled:opacity-60"
      >
        {signingOut ? "Signing out…" : "Sign out"}
      </button>
    </div>
  );
}
