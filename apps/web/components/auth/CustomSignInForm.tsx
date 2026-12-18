"use client";

import * as React from "react";
import Link from "next/link";
import { useAuth } from "@clerk/nextjs";
import { useSignIn } from "@clerk/nextjs/legacy";
import { ArrowRight, Eye, EyeOff, Lock } from "lucide-react";

export interface CustomSignInFormProps {
  redirectUrl?: string;
  /** Hide the "Create an account" link (used by the admin login). */
  hideSignUpLink?: boolean;
}

type SecondFactorStrategy = "totp" | "phone_code" | "email_code" | "backup_code";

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
  return "Invalid verification code or sign-in attempt. Please try again.";
}

function extractSecondFactors(
  factors: Array<{ strategy: string }> | null | undefined,
): SecondFactorStrategy[] {
  const list = factors ?? [];
  const available: SecondFactorStrategy[] = [];
  if (list.some((f) => f.strategy === "email_code")) available.push("email_code");
  if (list.some((f) => f.strategy === "totp")) available.push("totp");
  if (list.some((f) => f.strategy === "phone_code")) available.push("phone_code");
  if (list.some((f) => f.strategy === "backup_code")) available.push("backup_code");
  return available.length > 0 ? available : ["totp"];
}

const DEFAULT_SECOND_FACTORS: SecondFactorStrategy[] = ["totp"];

export function CustomSignInForm({ redirectUrl = "/dashboard", hideSignUpLink = false }: CustomSignInFormProps) {
  const { isLoaded: isAuthLoaded, isSignedIn } = useAuth();
  const { isLoaded, signIn, setActive } = useSignIn();

  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [showPassword, setShowPassword] = React.useState(false);
  const [mfaStrategy, setMfaStrategy] = React.useState<SecondFactorStrategy>("totp");
  const [mfaCode, setMfaCode] = React.useState("");
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const lastAutoSubmittedCodeRef = React.useRef<string | null>(null);

  const hasSupportedSecondFactors =
    Array.isArray(signIn?.supportedSecondFactors) &&
    signIn.supportedSecondFactors.length > 0;
  const isSecondFactorStatus =
    signIn?.status === "needs_second_factor" ||
    String(signIn?.status) === "needs_client_trust";
  const isSecondFactorStep = Boolean(
    isLoaded && isSecondFactorStatus && hasSupportedSecondFactors,
  );
  const shouldRedirectSignedIn = Boolean(isAuthLoaded && isSignedIn && !isSecondFactorStep);

  React.useEffect(() => {
    if (shouldRedirectSignedIn) {
      window.location.replace(redirectUrl);
    }
  }, [shouldRedirectSignedIn, redirectUrl]);

  const availableSecondFactors = isSecondFactorStep
    ? extractSecondFactors(signIn?.supportedSecondFactors)
    : DEFAULT_SECOND_FACTORS;
  const activeMfaStrategy: SecondFactorStrategy = availableSecondFactors.includes(mfaStrategy)
    ? mfaStrategy
    : (availableSecondFactors[0] ?? "totp");

  async function handlePasswordSignIn(e: React.FormEvent) {
    e.preventDefault();
    if (!isLoaded || !signIn || isSubmitting) return;
    setError(null);
    setIsSubmitting(true);
    try {
      let attempt = await signIn.create({
        identifier: email.trim(),
        password,
      });

      if (attempt.status === "needs_first_factor") {
        attempt = await signIn.attemptFirstFactor({
          strategy: "password",
          password,
        });
      }

      if (attempt.status === "complete") {
        await setActive({ session: attempt.createdSessionId });
        window.location.assign(redirectUrl);
        return;
      }

      if (
        attempt.status === "needs_second_factor" ||
        String(attempt.status) === "needs_client_trust"
      ) {
        const factors = attempt.supportedSecondFactors ?? [];
        const hasEmailCode = factors.some((f) => f.strategy === "email_code");
        if (hasEmailCode) {
          await signIn.prepareSecondFactor({ strategy: "email_code" });
          setMfaStrategy("email_code");
        }
        return;
      }

      setError("Sign-in could not be completed. Please check your details and try again.");
    } catch (err) {
      setError(getClerkErrorMessage(err));
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleGoogleSignIn() {
    if (!isLoaded || !signIn) return;
    setError(null);
    try {
      await signIn.authenticateWithRedirect({
        strategy: "oauth_google",
        redirectUrl: `/sso-callback?redirect_url=${encodeURIComponent(redirectUrl)}`,
        redirectUrlComplete: redirectUrl,
      });
    } catch (err) {
      setError(getClerkErrorMessage(err));
    }
  }

  async function submitSecondFactorCode(rawCode: string) {
    if (!isLoaded || !signIn || isSubmitting) return;

    setError(null);
    setIsSubmitting(true);

    try {
      const attempt = await signIn.attemptSecondFactor({
        strategy: activeMfaStrategy,
        code: rawCode.trim(),
      });

      if (attempt.status === "complete") {
        await setActive({ session: attempt.createdSessionId });
        window.location.assign(redirectUrl);
        return;
      }

      setError("Verification could not be completed. Check your code and try again.");
    } catch (err) {
      setError(getClerkErrorMessage(err));
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleVerifySecondFactor(e: React.FormEvent) {
    e.preventDefault();
    await submitSecondFactorCode(mfaCode);
  }

  if (shouldRedirectSignedIn) {
    return (
      <div className="space-y-2 py-4 text-center">
        <p className="font-serif text-base font-semibold text-ink">You&apos;re signed in</p>
        <p className="text-xs text-mut">Redirecting you to your Servyn account...</p>
      </div>
    );
  }

  if (isSecondFactorStep) {
    return (
      <form onSubmit={handleVerifySecondFactor} className="space-y-4">
        <div className="flex items-start gap-2.5 rounded-md border border-gold-200 bg-gold-50 p-3.5 text-xs text-ink-2">
          <Lock className="mt-0.5 size-4 shrink-0 text-gold-600" aria-hidden="true" />
          <p>
            {activeMfaStrategy === "backup_code"
              ? "Enter one of your saved 2FA backup codes."
              : activeMfaStrategy === "email_code"
                ? "Enter the 6-digit verification code sent to your email address."
                : activeMfaStrategy === "phone_code"
                  ? "Enter the 6-digit SMS code sent to your phone."
                  : "Enter the 6-digit code from your authenticator app."}
          </p>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="signin-2fa-code" className="block text-xs font-semibold text-ink-2">
            {activeMfaStrategy === "backup_code" ? "Backup code" : "Verification code"}
          </label>
          <input
            id="signin-2fa-code"
            type="text"
            inputMode={activeMfaStrategy === "backup_code" ? "text" : "numeric"}
            autoComplete="one-time-code"
            required
            maxLength={activeMfaStrategy === "backup_code" ? undefined : 6}
            value={mfaCode}
            onChange={(e) => {
              if (activeMfaStrategy === "backup_code") {
                setMfaCode(e.target.value);
                return;
              }
              const digits = e.target.value.replace(/\D/g, "").slice(0, 6);
              setMfaCode(digits);
              if (digits.length < 6) {
                lastAutoSubmittedCodeRef.current = null;
              } else if (lastAutoSubmittedCodeRef.current !== digits && !isSubmitting) {
                lastAutoSubmittedCodeRef.current = digits;
                void submitSecondFactorCode(digits);
              }
            }}
            placeholder={activeMfaStrategy === "backup_code" ? "XXXX-XXXX" : "000000"}
            className="w-full rounded-md border-[1.5px] border-line-2 bg-surface-2 px-3.5 py-2.5 text-center text-base font-semibold tracking-[0.2em] text-ink placeholder:text-mut focus:border-gold-500 focus:bg-surface focus:outline-none"
          />
        </div>

        {availableSecondFactors.length > 1 ? (
          <div className="flex flex-wrap gap-2">
            {availableSecondFactors.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => {
                  lastAutoSubmittedCodeRef.current = null;
                  setMfaStrategy(s);
                  setMfaCode("");
                  if ((s === "phone_code" || s === "email_code") && signIn) {
                    void signIn.prepareSecondFactor({ strategy: s });
                  }
                }}
                className={`cursor-pointer rounded-full border px-3 py-1 text-[11px] font-semibold ${
                  activeMfaStrategy === s
                    ? "border-leaf-800 bg-leaf-800 text-cream"
                    : "border-line-2 text-ink-2"
                }`}
              >
                {s === "email_code"
                  ? "Email code"
                  : s === "totp"
                    ? "Authenticator"
                    : s === "phone_code"
                      ? "SMS"
                      : "Backup code"}
              </button>
            ))}
          </div>
        ) : null}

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
          <span>{isSubmitting ? "Verifying..." : "Verify & sign in"}</span>
          <ArrowRight className="size-4" aria-hidden="true" />
        </button>

        {activeMfaStrategy === "email_code" || activeMfaStrategy === "phone_code" ? (
          <button
            type="button"
            onClick={() => {
              if (!signIn || isSubmitting) return;
              setError(null);
              void signIn.prepareSecondFactor({ strategy: activeMfaStrategy });
            }}
            disabled={!isLoaded || isSubmitting}
            className="inline-flex w-full cursor-pointer items-center justify-center rounded-full border border-line-2 bg-surface px-4 py-2.5 text-xs font-semibold text-leaf-700 transition-colors hover:bg-surface-2 disabled:opacity-60"
          >
            Resend code
          </button>
        ) : null}

        <button
          type="button"
          onClick={() => void handleGoogleSignIn()}
          disabled={!isLoaded || isSubmitting}
          className="inline-flex w-full cursor-pointer items-center justify-center rounded-full border border-line-2 bg-surface px-4 py-2.5 text-xs font-semibold text-ink-2 transition-colors hover:bg-surface-2 disabled:opacity-60"
        >
          Start over with Google
        </button>
      </form>
    );
  }

  return (
    <div className="space-y-4">
      <form onSubmit={handlePasswordSignIn} className="space-y-3.5">
        <div className="space-y-1.5">
          <label htmlFor="signin-email" className="block text-xs font-semibold text-ink-2">
            Email address
          </label>
          <input
            id="signin-email"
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
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="signin-password" className="block text-xs font-semibold text-ink-2">
              Password
            </label>
            <Link
              href="/forgot-password"
              className="text-xs font-medium text-leaf-700 hover:text-leaf-900 hover:underline"
            >
              Forgot password?
            </Link>
          </div>
          <div className="relative">
            <input
              id="signin-password"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter your password"
              className="w-full rounded-md border-[1.5px] border-line-2 bg-surface-2 px-3.5 py-2.5 pr-10 text-sm text-ink placeholder:text-mut focus:border-gold-500 focus:bg-surface focus:outline-none"
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? "Hide field value" : "Reveal field value"}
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

        <button
          type="submit"
          disabled={isSubmitting || !isLoaded}
          className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-linear-to-b from-grad-gold-1 to-grad-gold-2 px-5 py-3 text-sm font-semibold text-gold-ink shadow-gold transition-all hover:brightness-105 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60"
        >
          <span>{isSubmitting ? "Signing in..." : "Sign in"}</span>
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
        onClick={() => void handleGoogleSignIn()}
        disabled={!isLoaded || isSubmitting}
        className="inline-flex w-full cursor-pointer items-center justify-center gap-2.5 rounded-full border border-line-2 bg-surface px-4 py-3 text-sm font-semibold text-ink transition-colors hover:bg-surface-2 disabled:opacity-60"
      >
        <span className="font-serif text-base font-bold text-leaf-800" aria-hidden="true">
          G
        </span>
        <span>Continue with Google</span>
      </button>

      {error ? (
        <p
          role="alert"
          className="rounded-md bg-blush px-3 py-2 text-xs font-semibold text-blush-d"
        >
          {error}
        </p>
      ) : null}

      {hideSignUpLink ? null : (
        <p className="pt-1 text-center text-xs text-mut">
          New to Servyn?{" "}
          <Link href="/sign-up" className="font-semibold text-leaf-600 hover:text-leaf-700">
            Create an account
          </Link>
        </p>
      )}
    </div>
  );
}
