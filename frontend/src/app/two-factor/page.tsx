"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Loader2Icon, ShieldCheckIcon } from "lucide-react";

import { useAuth } from "@/components/AuthProvider";
import { AuthShell } from "@/components/auth/AuthShell";
import { AuthStatusBanner } from "@/components/auth/AuthStatusBanner";
import { OtpInput } from "@/components/auth/OtpInput";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { api, getErrorMessage } from "@/lib/api";

interface Pending2FA {
  challengeId: number;
  destination: string;
  rememberMe: boolean;
  expiresAt: string;
  devCode?: string;
}

function TwoFactorInner() {
  const router = useRouter();
  const params = useSearchParams();
  const { adoptAuth } = useAuth();
  const challengeParam = Number(params.get("challenge") ?? 0);

  const [pending, setPending] = React.useState<Pending2FA | null>(null);
  const [code, setCode] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const [submitting, setSubmitting] = React.useState(false);

  React.useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        const raw = sessionStorage.getItem("mybills.pending_2fa");
        if (!raw) return;
        const parsed = JSON.parse(raw) as Pending2FA;
        if (parsed.challengeId) {
          setPending(parsed);
        }
      } catch {
        // Ignore storage read errors.
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  const challengeId = pending?.challengeId || challengeParam || 0;

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;
    if (!challengeId) {
      setError("No active 2FA challenge found. Please sign in again.");
      return;
    }
    if (code.length !== 6) {
      setError("Enter the 6-digit verification code.");
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const payload = await api.auth.verifyTwoFactor({
        challengeId,
        code,
        rememberMe: pending?.rememberMe ?? true,
      });
      sessionStorage.removeItem("mybills.pending_2fa");
      adoptAuth(payload);
      router.replace("/dashboard");
    } catch (err) {
      setError(getErrorMessage(err));
      setSubmitting(false);
    }
  }

  return (
    <AuthShell
      title="Two-factor authentication"
      subtitle={
        pending?.destination
          ? `Enter the 6-digit code sent to ${pending.destination} to finish signing in.`
          : "Enter your 6-digit two-factor verification code to complete sign-in."
      }
      footer={
        <>
          Need to start over?{" "}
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
        {pending?.devCode && (
          <AuthStatusBanner tone="info">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span>
                Local 2FA code:{" "}
                <strong className="font-mono tracking-widest">
                  {pending.devCode}
                </strong>
              </span>
              <button
                type="button"
                onClick={() => setCode(pending.devCode ?? "")}
                className="font-semibold text-primary hover:underline"
              >
                Fill code
              </button>
            </div>
          </AuthStatusBanner>
        )}

        <div className="space-y-1.5">
          <Label className="text-sm font-medium">Authentication code</Label>
          <OtpInput
            value={code}
            onChange={setCode}
            disabled={submitting}
            idPrefix="tfa-code"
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
            <ShieldCheckIcon className="size-4" />
          )}
          {submitting ? "Verifying…" : "Verify & sign in"}
        </Button>
      </form>
    </AuthShell>
  );
}

export default function TwoFactorPage() {
  return (
    <React.Suspense fallback={null}>
      <TwoFactorInner />
    </React.Suspense>
  );
}
