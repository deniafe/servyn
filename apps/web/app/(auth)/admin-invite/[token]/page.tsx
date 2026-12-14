import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { currentUser } from "@clerk/nextjs/server";
import { ShieldAlert } from "lucide-react";
import { getDb } from "@servyn/db";
import { createIdentityRepository } from "@servyn/domain-identity";
import { AuthShell } from "@/components/auth/AuthShell";
import { CustomSignInForm } from "@/components/auth/CustomSignInForm";
import { AdminInviteAcceptClient } from "@/components/auth/AdminInviteAcceptClient";
import { getCurrentIdentity } from "@/lib/auth";

export const metadata: Metadata = {
  title: "Admin Invitation — Servyn",
  robots: { index: false, follow: false },
};

function isExpired(expiresAt: Date): boolean {
  return expiresAt.getTime() <= Date.now();
}

async function AdminInviteContent({ token }: { token: string }) {
  const repo = createIdentityRepository(getDb());
  const invitation = await repo.findAdminInvitationByToken(token).catch(() => null);

  if (!invitation || invitation.status !== "pending" || isExpired(invitation.expiresAt)) {
    return (
      <div className="space-y-4 text-center">
        <span className="mx-auto inline-flex size-12 items-center justify-center rounded-full bg-blush text-blush-d">
          <ShieldAlert className="size-6" aria-hidden="true" />
        </span>
        <p className="text-sm text-ink-2">
          {invitation?.status === "accepted"
            ? "This admin invitation has already been accepted."
            : invitation?.status === "revoked"
              ? "This admin invitation has been revoked."
              : "This admin invitation link is invalid or has expired."}
        </p>
        <Link
          href="/admin-login"
          className="inline-flex items-center justify-center rounded-full bg-leaf-800 px-5 py-2.5 text-sm font-semibold text-cream hover:bg-leaf-700"
        >
          Go to admin sign in
        </Link>
      </div>
    );
  }

  const current = await getCurrentIdentity();
  if (!current) {
    return (
      <div className="space-y-4">
        <div className="rounded-md border border-line bg-surface-2 p-3.5 text-xs text-ink-2">
          Sign in with Google using <strong>{invitation.email}</strong> to accept this admin
          invitation. Email &amp; password sign-in is not accepted.
        </div>
        <CustomSignInForm redirectUrl={`/admin-invite/${encodeURIComponent(token)}`} hideSignUpLink />
      </div>
    );
  }

  const clerkUser = await currentUser();
  const target = invitation.email.trim().toLowerCase();
  const isGoogleMatch = Boolean(
    clerkUser?.externalAccounts.some((acc) => {
      const provider = acc.provider.toLowerCase();
      return (
        (provider === "oauth_google" || provider === "google") &&
        acc.verification?.status === "verified" &&
        acc.emailAddress.trim().toLowerCase() === target
      );
    }),
  );

  return (
    <AdminInviteAcceptClient
      token={token}
      invitedEmail={invitation.email}
      adminRoles={invitation.adminRoles}
      expiresAtIso={invitation.expiresAt.toISOString()}
      isGoogleMatch={isGoogleMatch}
      currentEmail={current.identity.user.email}
    />
  );
}

export default async function AdminInvitePage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;

  return (
    <AuthShell
      badge="Admin invitation"
      badgeTone="gold"
      title="Accept admin invitation"
      subtitle="Admin access is restricted to invited Gmail accounts signed in with Google."
    >
      <Suspense fallback={<div className="h-32 rounded-md bg-surface-2" />}>
        <AdminInviteContent token={token} />
      </Suspense>
    </AuthShell>
  );
}
