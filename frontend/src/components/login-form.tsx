"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Loader2Icon, SmartphoneIcon } from "lucide-react";

import { useAuth } from "@/components/AuthProvider";
import { AuthStatusBanner } from "@/components/auth/AuthStatusBanner";
import { GoogleSignInButton } from "@/components/auth/GoogleSignInButton";
import { PasswordField } from "@/components/auth/PasswordField";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { getErrorMessage } from "@/lib/api";

export const DEMO_EMAIL = "demo@mybills.app";
export const DEMO_PASSWORD = "mybills123";

function isEmailValid(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}

export function LoginForm() {
  const router = useRouter();
  const { login } = useAuth();
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [rememberMe, setRememberMe] = React.useState(true);
  const [touched, setTouched] = React.useState<{ email?: boolean; password?: boolean }>({});
  const [error, setError] = React.useState<string | null>(null);
  const [submitting, setSubmitting] = React.useState(false);

  const emailError =
    touched.email && email.trim() && !isEmailValid(email)
      ? "Enter a valid email address"
      : touched.email && !email.trim()
        ? "Email is required"
        : null;
  const passwordError =
    touched.password && !password ? "Password is required" : null;

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;
    setTouched({ email: true, password: true });

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !isEmailValid(trimmedEmail) || !password) {
      setError("Enter a valid email address and password.");
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const response = await login(trimmedEmail, password, rememberMe);
      if ("requiresTwoFactor" in response) {
        sessionStorage.setItem(
          "mybills.pending_2fa",
          JSON.stringify({
            challengeId: response.challengeId,
            destination: response.destination,
            rememberMe: response.rememberMe,
            expiresAt: response.expiresAt,
            devCode: response.devCode ?? "",
          }),
        );
        router.push(`/two-factor?challenge=${response.challengeId}`);
        return;
      }
      if ("requiresVerification" in response) {
        sessionStorage.setItem(
          "mybills.pending_verify",
          JSON.stringify({
            email: response.email,
            devCode: response.devCode ?? "",
            devToken: response.devToken ?? "",
          }),
        );
        router.push(`/verify-email?email=${encodeURIComponent(response.email)}`);
        return;
      }
      router.replace("/dashboard");
    } catch (err) {
      setError(getErrorMessage(err));
      setSubmitting(false);
    }
  }

  function fillDemo() {
    setEmail(DEMO_EMAIL);
    setPassword(DEMO_PASSWORD);
    setTouched({});
    setError(null);
  }

  return (
    <form className="space-y-4" onSubmit={handleSubmit} noValidate>
      {error && <AuthStatusBanner tone="error">{error}</AuthStatusBanner>}

      <div className="space-y-1.5">
        <Label htmlFor="login-email" className="text-sm font-medium text-foreground">
          Email address
        </Label>
        <Input
          id="login-email"
          name="email"
          type="email"
          placeholder="you@company.com"
          autoComplete="email"
          autoFocus
          required
          value={email}
          onChange={(e) => {
            setEmail(e.target.value);
            if (error) setError(null);
          }}
          onBlur={() => setTouched((prev) => ({ ...prev, email: true }))}
          disabled={submitting}
          aria-invalid={Boolean(emailError)}
          aria-describedby={emailError ? "login-email-error" : undefined}
          className="h-10 rounded-md bg-background text-sm"
        />
        {emailError && (
          <p id="login-email-error" className="text-xs text-destructive" role="alert">
            {emailError}
          </p>
        )}
      </div>

      <PasswordField
        id="login-password"
        name="password"
        label="Password"
        placeholder="Enter your password"
        autoComplete="current-password"
        required
        value={password}
        onChange={(next) => {
          setPassword(next);
          if (error) setError(null);
        }}
        onBlur={() => setTouched((prev) => ({ ...prev, password: true }))}
        disabled={submitting}
        error={passwordError}
        labelRight={
          <Link
            href="/forgot-password"
            className="text-xs font-medium text-primary hover:underline hover:underline-offset-4"
          >
            Forgot password?
          </Link>
        }
      />

      <div className="flex items-center justify-between gap-2 pt-0.5">
        <label className="flex cursor-pointer items-center gap-2 text-xs text-muted-foreground select-none">
          <Checkbox
            checked={rememberMe}
            onCheckedChange={(checked) => setRememberMe(checked === true)}
            disabled={submitting}
          />
          Remember me for 30 days
        </label>
        <Link
          href="/verify-otp"
          className="inline-flex items-center gap-1 text-xs font-medium text-foreground hover:text-primary hover:underline hover:underline-offset-4"
        >
          <SmartphoneIcon className="size-3.5" aria-hidden="true" />
          Sign in with OTP
        </Link>
      </div>

      <Button
        type="submit"
        className="h-10 w-full rounded-md"
        disabled={submitting}
      >
        {submitting && <Loader2Icon className="size-4 animate-spin" />}
        {submitting ? "Signing in…" : "Sign in"}
      </Button>

      <GoogleSignInButton
        rememberMe={rememberMe}
        onSuccess={() => router.replace("/dashboard")}
        onError={(msg) => setError(msg)}
      />

      <div className="rounded-md border border-border bg-muted/40 px-3.5 py-2.5">
        <div className="flex items-center justify-between gap-3">
          <span className="text-xs font-medium text-foreground">
            Demo account
          </span>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={fillDemo}
            disabled={submitting}
            className="text-xs font-semibold text-primary hover:underline hover:underline-offset-4 disabled:opacity-50"
          >
            Use demo
          </button>
        </div>
        <p className="mt-0.5 font-mono text-[11px] text-muted-foreground">
          {DEMO_EMAIL} · {DEMO_PASSWORD}
        </p>
      </div>
    </form>
  );
}
