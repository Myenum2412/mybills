"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Loader2Icon } from "lucide-react";

import { AuthShell } from "@/components/auth/AuthShell";
import { AuthStatusBanner } from "@/components/auth/AuthStatusBanner";
import { OtpInput } from "@/components/auth/OtpInput";
import { PasswordField } from "@/components/auth/PasswordField";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api, getErrorMessage } from "@/lib/api";

function ResetPasswordInner() {
  const router = useRouter();
  const params = useSearchParams();
  const tokenParam = params.get("token") ?? "";
  const emailParam = params.get("email") ?? "";

  const [email, setEmail] = React.useState(emailParam);
  const [code, setCode] = React.useState("");
  const [devCode, setDevCode] = React.useState("");
  const [newPassword, setNewPassword] = React.useState("");
  const [confirmPassword, setConfirmPassword] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const [success, setSuccess] = React.useState<string | null>(null);
  const [submitting, setSubmitting] = React.useState(false);

  React.useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        const raw = sessionStorage.getItem("mybills.pending_reset");
        if (!raw) return;
        const parsed = JSON.parse(raw) as { email?: string; devCode?: string };
        if (parsed.devCode) setDevCode(parsed.devCode);
        if (!emailParam && parsed.email) setEmail(parsed.email);
      } catch {
        // Ignore storage read errors.
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, [emailParam]);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;
    if (!tokenParam && (!email.trim() || code.length !== 6)) {
      setError("Enter your email and 6-digit reset code.");
      return;
    }
    if (newPassword.length < 8) {
      setError("New password must be at least 8 characters.");
      return;
    }
    if (confirmPassword !== newPassword) {
      setError("Passwords do not match.");
      return;
    }

    setSubmitting(true);
    setError(null);
    setSuccess(null);

    try {
      const res = await api.auth.resetPassword({
        token: tokenParam || undefined,
        email: tokenParam ? undefined : email.trim().toLowerCase(),
        code: tokenParam ? undefined : code,
        newPassword,
        confirmPassword,
      });
      sessionStorage.removeItem("mybills.pending_reset");
      setSuccess(res.message);
      setTimeout(() => router.replace("/login"), 1200);
    } catch (err) {
      setError(getErrorMessage(err));
      setSubmitting(false);
    }
  }

  return (
    <AuthShell
      title="Reset password"
      subtitle="Set a new password for your account. All previous sessions will be signed out."
      footer={
        <>
          Need a new reset code?{" "}
          <Link
            href="/forgot-password"
            className="font-medium text-primary hover:underline hover:underline-offset-4"
          >
            Request another
          </Link>
        </>
      }
    >
      <form className="space-y-4" onSubmit={handleSubmit} noValidate>
        {error && <AuthStatusBanner tone="error">{error}</AuthStatusBanner>}
        {success && <AuthStatusBanner tone="success">{success}</AuthStatusBanner>}
        {devCode && !tokenParam && (
          <AuthStatusBanner tone="info">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span>
                Local reset code:{" "}
                <strong className="font-mono tracking-widest">{devCode}</strong>
              </span>
              <button
                type="button"
                onClick={() => setCode(devCode)}
                className="font-semibold text-primary hover:underline"
              >
                Fill code
              </button>
            </div>
          </AuthStatusBanner>
        )}

        {!tokenParam && (
          <>
            <div className="space-y-1.5">
              <Label htmlFor="rp-email" className="text-sm font-medium">
                Email address
              </Label>
              <Input
                id="rp-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@company.com"
                disabled={submitting}
                className="h-10 rounded-md bg-background text-sm"
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-sm font-medium">Reset code</Label>
              <OtpInput
                value={code}
                onChange={setCode}
                disabled={submitting}
                idPrefix="rp-code"
              />
            </div>
          </>
        )}

        <PasswordField
          id="rp-password"
          label="New password"
          value={newPassword}
          onChange={setNewPassword}
          placeholder="Minimum 8 characters"
          autoComplete="new-password"
          showStrength
          disabled={submitting}
          required
        />

        <PasswordField
          id="rp-confirm"
          label="Confirm new password"
          value={confirmPassword}
          onChange={setConfirmPassword}
          placeholder="Re-enter new password"
          autoComplete="new-password"
          disabled={submitting}
          error={
            confirmPassword && confirmPassword !== newPassword
              ? "Passwords do not match"
              : null
          }
          required
        />

        <Button
          type="submit"
          className="h-10 w-full rounded-md"
          disabled={submitting}
        >
          {submitting && <Loader2Icon className="size-4 animate-spin" />}
          {submitting ? "Updating password…" : "Reset password"}
        </Button>
      </form>
    </AuthShell>
  );
}

export default function ResetPasswordPage() {
  return (
    <React.Suspense fallback={null}>
      <ResetPasswordInner />
    </React.Suspense>
  );
}
