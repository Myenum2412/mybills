"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Loader2Icon, MailCheckIcon } from "lucide-react";

import { useAuth } from "@/components/AuthProvider";
import { AuthShell } from "@/components/auth/AuthShell";
import { AuthStatusBanner } from "@/components/auth/AuthStatusBanner";
import { OtpInput } from "@/components/auth/OtpInput";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api, getErrorMessage } from "@/lib/api";

function VerifyEmailInner() {
  const router = useRouter();
  const params = useSearchParams();
  const { adoptAuth } = useAuth();
  const tokenParam = params.get("token") ?? "";
  const emailParam = params.get("email") ?? "";

  const [email, setEmail] = React.useState(emailParam);
  const [code, setCode] = React.useState("");
  const [devCode, setDevCode] = React.useState("");
  const [cooldown, setCooldown] = React.useState(0);
  const [error, setError] = React.useState<string | null>(null);
  const [info, setInfo] = React.useState<string | null>(null);
  const [submitting, setSubmitting] = React.useState(false);
  const [resending, setResending] = React.useState(false);

  React.useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        const raw = sessionStorage.getItem("mybills.pending_verify");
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

  React.useEffect(() => {
    if (cooldown <= 0) return;
    const t = window.setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => window.clearTimeout(t);
  }, [cooldown]);

  // If opened from a direct verification link (?token=...), verify immediately.
  React.useEffect(() => {
    if (!tokenParam) return;
    let cancelled = false;
    api.auth
      .verifyEmail({ token: tokenParam })
      .then((payload) => {
        if (cancelled) return;
        sessionStorage.removeItem("mybills.pending_verify");
        adoptAuth(payload);
        router.replace("/dashboard");
      })
      .catch((err) => {
        if (!cancelled) setError(getErrorMessage(err));
      });
    return () => {
      cancelled = true;
    };
  }, [tokenParam, adoptAuth, router]);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;
    if (!email.trim() || code.length !== 6) {
      setError("Enter your email and the 6-digit verification code.");
      return;
    }
    setSubmitting(true);
    setError(null);
    setInfo(null);
    try {
      const payload = await api.auth.verifyEmail({
        email: email.trim().toLowerCase(),
        code,
      });
      sessionStorage.removeItem("mybills.pending_verify");
      adoptAuth(payload);
      router.replace("/dashboard");
    } catch (err) {
      setError(getErrorMessage(err));
      setSubmitting(false);
    }
  }

  async function handleResend() {
    if (resending || cooldown > 0 || !email.trim()) return;
    setResending(true);
    setError(null);
    setInfo(null);
    try {
      const res = await api.auth.resendVerification(email.trim().toLowerCase());
      setInfo(res.message);
      if (res.devCode) setDevCode(res.devCode);
      setCooldown(30);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setResending(false);
    }
  }

  return (
    <AuthShell
      title="Verify your email"
      subtitle="Enter the 6-digit code sent to your email address to activate your workspace."
      footer={
        <>
          Want to use a different account?{" "}
          <Link
            href="/login"
            className="font-medium text-primary hover:underline hover:underline-offset-4"
          >
            Back to sign in
          </Link>
        </>
      }
    >
      <form className="space-y-4" onSubmit={handleSubmit} noValidate>
        {error && <AuthStatusBanner tone="error">{error}</AuthStatusBanner>}
        {info && <AuthStatusBanner tone="success">{info}</AuthStatusBanner>}
        {devCode && (
          <AuthStatusBanner tone="info">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span>
                Local verification code:{" "}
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

        <div className="space-y-1.5">
          <Label htmlFor="ve-email" className="text-sm font-medium">
            Email address
          </Label>
          <Input
            id="ve-email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@company.com"
            disabled={submitting}
            className="h-10 rounded-md bg-background text-sm"
          />
        </div>

        <div className="space-y-1.5">
          <Label className="text-sm font-medium">Verification code</Label>
          <OtpInput
            value={code}
            onChange={setCode}
            disabled={submitting}
            idPrefix="ve-code"
          />
        </div>

        <Button
          type="submit"
          className="h-10 w-full rounded-md"
          disabled={submitting || code.length !== 6}
        >
          {submitting ? (
            <Loader2Icon className="size-4 animate-spin" />
          ) : (
            <MailCheckIcon className="size-4" />
          )}
          {submitting ? "Verifying…" : "Verify email & continue"}
        </Button>

        <div className="flex items-center justify-between text-xs text-muted-foreground">
          <span>Didn&apos;t receive a code?</span>
          <button
            type="button"
            onClick={() => void handleResend()}
            disabled={resending || cooldown > 0 || !email.trim()}
            className="font-medium text-primary hover:underline disabled:opacity-50"
          >
            {cooldown > 0
              ? `Resend in ${cooldown}s`
              : resending
                ? "Sending…"
                : "Resend code"}
          </button>
        </div>
      </form>
    </AuthShell>
  );
}

export default function VerifyEmailPage() {
  return (
    <React.Suspense fallback={null}>
      <VerifyEmailInner />
    </React.Suspense>
  );
}
