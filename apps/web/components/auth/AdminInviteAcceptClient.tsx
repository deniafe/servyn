"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { SignOutButton } from "@clerk/nextjs";
import { CheckCircle2, Loader2, ShieldAlert } from "lucide-react";
import { ADMIN_ROLE_META, type AdminRole } from "@servyn/shared";

interface Props {
  token: string;
  invitedEmail: string;
  adminRoles: AdminRole[];
  expiresAtIso: string;
  isGoogleMatch: boolean;
  currentEmail: string;
}

export function AdminInviteAcceptClient({
  token,
  invitedEmail,
  adminRoles,
  expiresAtIso,
  isGoogleMatch,
  currentEmail,
}: Props) {
  const router = useRouter();
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  async function handleAccept() {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/v1/admin-invitations/accept", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token }),
      });
      const json: unknown = await res.json().catch(() => ({}));
      if (!res.ok) {
        const msg =
          typeof json === "object" &&
          json !== null &&
          "error" in json &&
          typeof json.error === "object" &&
          json.error !== null &&
          "message" in json.error &&
          typeof json.error.message === "string"
            ? json.error.message
            : "Could not accept invitation";
        throw new Error(msg);
      }
      router.push("/admin");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="rounded-md border border-line bg-surface-2 p-4 space-y-2">
        <p className="text-xs font-semibold uppercase tracking-[0.08em] text-mut">
          Invited Gmail
        </p>
        <p className="text-sm font-semibold text-ink">{invitedEmail}</p>
        <p className="pt-1 text-xs font-semibold uppercase tracking-[0.08em] text-mut">
          Assigned roles
        </p>
        <div className="flex flex-wrap gap-1.5">
          {adminRoles.map((r) => (
            <span
              key={r}
              className={`rounded-full px-2.5 py-0.5 text-[11.5px] font-bold ${ADMIN_ROLE_META[r].pillClass}`}
            >
              {ADMIN_ROLE_META[r].label}
            </span>
          ))}
        </div>
        <p className="pt-1 text-[11.5px] text-mut">
          Expires{" "}
          {new Date(expiresAtIso).toLocaleDateString("en-GB", {
            day: "numeric",
            month: "long",
            year: "numeric",
            timeZone: "Europe/London",
          })}
        </p>
      </div>

      {isGoogleMatch ? (
        <>
          <div className="flex items-start gap-2.5 rounded-md bg-mint px-3.5 py-3 text-xs text-mint-d">
            <CheckCircle2 className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <span>
              Signed in with Google as <strong>{currentEmail}</strong>. Ready to activate your admin
              access.
            </span>
          </div>

          {error && (
            <p role="alert" className="rounded-md bg-blush px-3 py-2 text-xs font-semibold text-blush-d">
              {error}
            </p>
          )}

          <button
            type="button"
            onClick={handleAccept}
            disabled={loading}
            className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-linear-to-b from-grad-gold-1 to-grad-gold-2 px-5 py-3 text-sm font-semibold text-gold-ink shadow-gold transition-all hover:brightness-105 disabled:opacity-60"
          >
            {loading && <Loader2 className="size-4 animate-spin" />}
            {loading ? "Activating admin access…" : "Accept admin invitation"}
          </button>
        </>
      ) : (
        <div className="space-y-4">
          <div className="flex items-start gap-2.5 rounded-md bg-blush px-3.5 py-3 text-xs text-blush-d">
            <ShieldAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <span>
              You are currently signed in as <strong>{currentEmail}</strong>, which does not have a
              verified Google sign-in matching <strong>{invitedEmail}</strong>. Email &amp; password
              accounts cannot accept admin invitations.
            </span>
          </div>
          <SignOutButton redirectUrl={`/admin-invite/${encodeURIComponent(token)}`}>
            <button
              type="button"
              className="inline-flex w-full cursor-pointer items-center justify-center rounded-full bg-leaf-800 px-5 py-2.5 text-sm font-semibold text-cream transition-colors hover:bg-leaf-700"
            >
              Sign out &amp; continue with Google
            </button>
          </SignOutButton>
        </div>
      )}
    </div>
  );
}
