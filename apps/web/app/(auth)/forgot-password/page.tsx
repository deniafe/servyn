import type { Metadata } from "next";
import { AuthShell } from "@/components/auth/AuthShell";
import { CustomForgotPasswordForm } from "@/components/auth/CustomForgotPasswordForm";

export const metadata: Metadata = {
  title: "Reset password — Servyn",
  robots: { index: false, follow: false },
};

export default function ForgotPasswordPage() {
  return (
    <AuthShell
      badge="Account recovery"
      badgeTone="gold"
      title="Reset your password"
      subtitle="Enter your email address and we'll send you a verification code to choose a new password."
      quote="One account for booking trusted local services, shopping the African market, and managing your business."
      quoteAuthor="Servyn · Manchester"
    >
      <CustomForgotPasswordForm />
    </AuthShell>
  );
}
