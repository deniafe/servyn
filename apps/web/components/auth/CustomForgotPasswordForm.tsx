"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useSignIn } from "@clerk/nextjs/legacy";
import { ArrowLeft, Eye, EyeOff } from "lucide-react";

function extractClerkError(err: unknown): string {
  if (typeof err === "object" && err !== null && "errors" in err && Array.isArray(err.errors)) {
    const first: unknown = err.errors[0];
    if (typeof first === "object" && first !== null) {
      if ("longMessage" in first && typeof first.longMessage === "string" && first.longMessage) {
        return first.longMessage;
      }
      if ("message" in first && typeof first.message === "string" && first.message) {
        return first.message;
      }
    }
  }
  if (err instanceof Error && err.message) return err.message;
  return "Something went wrong. Please try again.";
}

export function CustomForgotPasswordForm() {
  const router = useRouter();
  const { isLoaded, signIn, setActive } = useSignIn();

  const [step, setStep] = React.useState<"request" | "reset">("request");
  const [email, setEmail] = React.useState("");
  const [code, setCode] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [showPassword, setShowPassword] = React.useState(false);
  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  async function handleRequestCode(e: React.FormEvent) {
    e.preventDefault();
    if (!isLoaded || !signIn) return;
    setError(null);
    setSubmitting(true);
    try {
      await signIn.create({
        strategy: "reset_password_email_code",
        identifier: email.trim(),
      });
      setStep("reset");
    } catch (err) {
      setError(extractClerkError(err));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleResetPassword(e: React.FormEvent) {
    e.preventDefault();
    if (!isLoaded || !signIn) return;
    setError(null);
    setSubmitting(true);
    try {
      const result = await signIn.attemptFirstFactor({
        strategy: "reset_password_email_code",
        code: code.trim(),
        password,
      });

      if (result.status === "complete") {
        await setActive({ session: result.createdSessionId });
        router.push("/dashboard");
        router.refresh();
        return;
      }

      if (result.status === "needs_second_factor") {
        router.push("/sign-in?reset=success");
        return;
      }

      setError("Could not complete password reset. Please check the code and try again.");
    } catch (err) {
      setError(extractClerkError(err));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-4">
      {step === "request" ? (
        <form onSubmit={(e) => void handleRequestCode(e)} className="space-y-3.5">
          <div className="space-y-1.5">
            <label htmlFor="reset-email" className="block text-xs font-semibold text-ink-2">
              Email address
            </label>
            <input
              id="reset-email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="w-full rounded-md border-[1.5px] border-line-2 bg-surface-2 px-3.5 py-2.5 text-sm text-ink placeholder:text-mut focus:border-gold-500 focus:bg-surface focus:outline-none"
            />
          </div>

          {error && (
            <p className="rounded-md bg-blush px-3 py-2 text-xs font-semibold text-blush-d">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={!isLoaded || submitting}
            className="w-full cursor-pointer rounded-full bg-linear-to-b from-grad-gold-1 to-grad-gold-2 px-5 py-2.5 text-sm font-semibold text-gold-ink shadow-gold transition-all hover:brightness-105 disabled:opacity-50"
          >
            {submitting ? "Sending code…" : "Send reset code"}
          </button>
        </form>
      ) : (
        <form onSubmit={(e) => void handleResetPassword(e)} className="space-y-3.5">
          <p className="text-xs text-mut">
            We sent a 6-digit verification code to <span className="font-semibold text-ink">{email}</span>.
          </p>
          <div className="space-y-1.5">
            <label htmlFor="reset-code" className="block text-xs font-semibold text-ink-2">
              Verification code
            </label>
            <input
              id="reset-code"
              type="text"
              inputMode="numeric"
              required
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="123456"
              className="w-full rounded-md border-[1.5px] border-line-2 bg-surface-2 px-3.5 py-2.5 text-sm text-ink placeholder:text-mut focus:border-gold-500 focus:bg-surface focus:outline-none"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="reset-password" className="block text-xs font-semibold text-ink-2">
              New password
            </label>
            <div className="relative">
              <input
                id="reset-password"
                type={showPassword ? "text" : "password"}
                autoComplete="new-password"
                required
                minLength={15}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="At least 15 characters"
                className="w-full rounded-md border-[1.5px] border-line-2 bg-surface-2 px-3.5 py-2.5 pr-10 text-sm text-ink placeholder:text-mut focus:border-gold-500 focus:bg-surface focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? "Hide password" : "Reveal password"}
                className="absolute inset-y-0 right-2.5 inline-flex cursor-pointer items-center text-mut hover:text-ink"
              >
                {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
              </button>
            </div>
          </div>

          {error && (
            <p className="rounded-md bg-blush px-3 py-2 text-xs font-semibold text-blush-d">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={!isLoaded || submitting}
            className="w-full cursor-pointer rounded-full bg-linear-to-b from-grad-gold-1 to-grad-gold-2 px-5 py-2.5 text-sm font-semibold text-gold-ink shadow-gold transition-all hover:brightness-105 disabled:opacity-50"
          >
            {submitting ? "Updating password…" : "Set new password"}
          </button>
        </form>
      )}

      <div className="pt-2 text-center">
        <Link
          href="/sign-in"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-leaf-700 hover:text-leaf-900 hover:underline"
        >
          <ArrowLeft className="size-3.5" aria-hidden="true" />
          Back to sign in
        </Link>
      </div>
    </div>
  );
}
