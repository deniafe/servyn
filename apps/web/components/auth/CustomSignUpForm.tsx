"use client";

import * as React from "react";
import Link from "next/link";
import { useAuth } from "@clerk/nextjs";
import { useSignUp } from "@clerk/nextjs/legacy";
import { ArrowRight, Eye, EyeOff, Mail } from "lucide-react";

export interface CustomSignUpFormProps {
  redirectTo: string;
  inviteToken?: string;
}

function getClerkErrorMessage(err: unknown): string {
  if (typeof err === "object" && err !== null) {
    if ("errors" in err && Array.isArray(err.errors) && err.errors.length > 0) {
      const first: unknown = err.errors[0];
      if (typeof first === "object" && first !== null) {
        if ("longMessage" in first && typeof first.longMessage === "string") {
          return first.longMessage;
        }
        if ("message" in first && typeof first.message === "string") {
          return first.message;
        }
      }
    }
    if ("message" in err && typeof err.message === "string") {
      return err.message;
    }
  }
  return "Could not create your account. Please try again.";
}

export function CustomSignUpForm({ redirectTo, inviteToken }: CustomSignUpFormProps) {
  const { isLoaded: isAuthLoaded, isSignedIn } = useAuth();
  const { isLoaded, signUp, setActive } = useSignUp();

  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [acceptedTerms, setAcceptedTerms] = React.useState(false);
  const [showPassword, setShowPassword] = React.useState(false);
  const [pendingVerification, setPendingVerification] = React.useState(false);
  const [verificationCode, setVerificationCode] = React.useState("");
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const shouldRedirectSignedIn = Boolean(isAuthLoaded && isSignedIn);

  React.useEffect(() => {
    if (!inviteToken) return;
    document.cookie = `sv_vendor_invite=${encodeURIComponent(inviteToken)}; path=/; max-age=86400; samesite=lax`;
  }, [inviteToken]);

  async function claimInviteIfPresent() {
    if (!inviteToken) return;
    await fetch("/api/v1/me/claim-invitation", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ inviteToken }),
    }).catch(() => {});
  }

  React.useEffect(() => {
    if (shouldRedirectSignedIn) {
      window.location.replace(redirectTo);
    }
  }, [shouldRedirectSignedIn, redirectTo]);

  async function handlePasswordSignUp(e: React.FormEvent) {
    e.preventDefault();
    if (!isLoaded || !signUp || isSubmitting) return;
    if (!acceptedTerms) {
      setError("Please confirm you are 18+ and agree to our Terms & Privacy Policy.");
      return;
    }
    setError(null);
    setIsSubmitting(true);
    try {
      const result = await signUp.create({
        emailAddress: email.trim(),
        password,
      });

      if (result.status === "complete") {
        await setActive({ session: result.createdSessionId });
        await claimInviteIfPresent();
        window.location.assign(redirectTo);
        return;
      }

      if (result.status === "missing_requirements") {
        await signUp.prepareEmailAddressVerification({ strategy: "email_code" });
        setPendingVerification(true);
        return;
      }

      setError("Could not complete sign-up. Please check your details and try again.");
    } catch (err) {
      setError(getClerkErrorMessage(err));
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleVerifyEmailCode(e: React.FormEvent) {
    e.preventDefault();
    if (!isLoaded || !signUp || isSubmitting) return;
    setError(null);
    setIsSubmitting(true);
    try {
      const attempt = await signUp.attemptEmailAddressVerification({
        code: verificationCode.trim(),
      });

      if (attempt.status === "complete") {
        await setActive({ session: attempt.createdSessionId });
        await claimInviteIfPresent();
        window.location.assign(redirectTo);
        return;
      }

      setError("Verification could not be completed. Please check the code and try again.");
    } catch (err) {
      setError(getClerkErrorMessage(err));
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleResendCode() {
    if (!isLoaded || !signUp || isSubmitting) return;
    setError(null);
    try {
      await signUp.prepareEmailAddressVerification({ strategy: "email_code" });
    } catch (err) {
      setError(getClerkErrorMessage(err));
    }
  }

  async function handleGoogleSignUp() {
    if (!isLoaded || !signUp) return;
    if (!acceptedTerms) {
      setError("Please confirm you are 18+ and agree to our Terms & Privacy Policy.");
      return;
    }
    setError(null);
    try {
      await signUp.authenticateWithRedirect({
        strategy: "oauth_google",
        redirectUrl: `/sso-callback?redirect_url=${encodeURIComponent(redirectTo)}`,
        redirectUrlComplete: redirectTo,
      });
    } catch (err) {
      setError(getClerkErrorMessage(err));
    }
  }

  if (shouldRedirectSignedIn) {
    return (
      <div className="space-y-2 py-4 text-center">
        <p className="font-serif text-base font-semibold text-ink">You&apos;re signed in</p>
        <p className="text-xs text-mut">Redirecting you to your Servyn account...</p>
      </div>
    );
  }

  if (pendingVerification) {
    return (
      <form onSubmit={handleVerifyEmailCode} className="space-y-4">
        <div className="flex items-start gap-2.5 rounded-md border border-gold-200 bg-gold-50 p-3.5 text-xs text-ink-2">
          <Mail className="mt-0.5 size-4 shrink-0 text-gold-600" aria-hidden="true" />
          <p>
            We sent a 6-digit verification code to{" "}
            <span className="font-semibold text-ink">{email}</span>. Enter it below to finish
            creating your account.
          </p>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="signup-code" className="block text-xs font-semibold text-ink-2">
            Verification code
          </label>
          <input
            id="signup-code"
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            required
            maxLength={6}
            value={verificationCode}
            onChange={(e) => setVerificationCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
            placeholder="000000"
            className="w-full rounded-md border-[1.5px] border-line-2 bg-surface-2 px-3.5 py-2.5 text-center text-base font-semibold tracking-[0.2em] text-ink placeholder:text-mut focus:border-gold-500 focus:bg-surface focus:outline-none"
          />
        </div>

        {error ? (
          <p
            role="alert"
            className="rounded-md bg-blush px-3 py-2 text-xs font-semibold text-blush-d"
          >
            {error}
          </p>
        ) : null}

        <button
          type="submit"
          disabled={isSubmitting || !isLoaded}
          className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-linear-to-b from-grad-gold-1 to-grad-gold-2 px-5 py-3 text-sm font-semibold text-gold-ink shadow-gold transition-all hover:brightness-105 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60"
        >
          <span>{isSubmitting ? "Verifying..." : "Verify & continue"}</span>
          <ArrowRight className="size-4" aria-hidden="true" />
        </button>

        <div className="flex items-center justify-between text-xs">
          <button
            type="button"
            onClick={() => void handleResendCode()}
            disabled={isSubmitting}
            className="cursor-pointer font-semibold text-leaf-700 hover:underline disabled:opacity-60"
          >
            Resend code
          </button>
          <button
            type="button"
            onClick={() => {
              setPendingVerification(false);
              setVerificationCode("");
              setError(null);
            }}
            disabled={isSubmitting}
            className="cursor-pointer text-mut hover:text-ink disabled:opacity-60"
          >
            Use a different email
          </button>
        </div>
      </form>
    );
  }

  return (
    <div className="space-y-4">
      <form onSubmit={handlePasswordSignUp} className="space-y-3.5">
        <div className="space-y-1.5">
          <label htmlFor="signup-email" className="block text-xs font-semibold text-ink-2">
            Email address
          </label>
          <input
            id="signup-email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            className="w-full rounded-md border-[1.5px] border-line-2 bg-surface-2 px-3.5 py-2.5 text-sm text-ink placeholder:text-mut focus:border-gold-500 focus:bg-surface focus:outline-none"
          />
        </div>

        <div className="space-y-1.5">
          <label htmlFor="signup-password" className="block text-xs font-semibold text-ink-2">
            Password
          </label>
          <div className="relative">
            <input
              id="signup-password"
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
              aria-label={showPassword ? "Hide password" : "Show password"}
              className="absolute inset-y-0 right-2.5 inline-flex cursor-pointer items-center text-mut hover:text-ink"
            >
              {showPassword ? (
                <EyeOff className="size-4" aria-hidden="true" />
              ) : (
                <Eye className="size-4" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>

        <label className="flex cursor-pointer items-start gap-2.5 text-xs leading-relaxed text-ink-2">
          <input
            type="checkbox"
            checked={acceptedTerms}
            onChange={(e) => setAcceptedTerms(e.target.checked)}
            className="mt-0.5 size-4 rounded border-line-2 accent-leaf-700"
          />
          <span>
            I confirm that I am at least 18 years old and agree to Servyn&apos;s{" "}
            <Link
              href="/terms"
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-leaf-700 hover:underline"
            >
              Terms
            </Link>{" "}
            and{" "}
            <Link
              href="/privacy"
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-leaf-700 hover:underline"
            >
              Privacy Policy
            </Link>
            .
          </span>
        </label>

        <button
          type="submit"
          disabled={isSubmitting || !isLoaded}
          className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-linear-to-b from-grad-gold-1 to-grad-gold-2 px-5 py-3 text-sm font-semibold text-gold-ink shadow-gold transition-all hover:brightness-105 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60"
        >
          <span>{isSubmitting ? "Creating account..." : "Create account"}</span>
          <ArrowRight className="size-4" aria-hidden="true" />
        </button>
      </form>

      <div className="relative flex items-center py-0.5">
        <div className="h-px flex-1 bg-line" />
        <span className="px-3 text-[11px] font-semibold uppercase tracking-wider text-mut">
          or
        </span>
        <div className="h-px flex-1 bg-line" />
      </div>

      <button
        type="button"
        onClick={() => void handleGoogleSignUp()}
        disabled={!isLoaded || isSubmitting}
        className="inline-flex w-full cursor-pointer items-center justify-center gap-2.5 rounded-full border border-line-2 bg-surface px-4 py-3 text-sm font-semibold text-ink transition-colors hover:bg-surface-2 disabled:opacity-60"
      >
        <span className="font-serif text-base font-bold text-leaf-800" aria-hidden="true">
          G
        </span>
        <span>Continue with Google</span>
      </button>

      <div id="clerk-captcha" />

      {error ? (
        <p
          role="alert"
          className="rounded-md bg-blush px-3 py-2 text-xs font-semibold text-blush-d"
        >
          {error}
        </p>
      ) : null}

      <p className="pt-1 text-center text-xs text-mut">
        Already have an account?{" "}
        <Link href="/sign-in" className="font-semibold text-leaf-600 hover:text-leaf-700">
          Sign in
        </Link>
      </p>
    </div>
  );
}
