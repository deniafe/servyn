import { Suspense } from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthShell } from "@/components/auth/AuthShell";
import { AdminLoginDenied } from "@/components/auth/AdminLoginDenied";
import { CustomSignInForm } from "@/components/auth/CustomSignInForm";
import { getCurrentIdentity } from "@/lib/auth";

export const metadata: Metadata = {
  title: "Administrator sign in — Servyn",
  robots: { index: false, follow: false },
};

async function AdminLoginContent() {
  const current = await getCurrentIdentity();

  if (current) {
    if (current.identity.user.isAdmin && current.identity.user.status === "active") {
      redirect("/admin");
    }
    return <AdminLoginDenied />;
  }

  return <CustomSignInForm redirectUrl="/admin" hideSignUpLink />;
}

export default function AdminLoginPage() {
  return (
    <AuthShell
      badge="Administrators only"
      badgeTone="blush"
      title="Administrator sign in"
      subtitle="Access to the Servyn admin console is restricted to approved administrator accounts."
    >
      <Suspense fallback={<div className="h-24 rounded-md bg-surface-2" />}>
        <AdminLoginContent />
      </Suspense>
    </AuthShell>
  );
}
