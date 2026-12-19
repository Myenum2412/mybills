"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Loader2Icon, SmartphoneIcon } from "lucide-react";

import { useAuth } from "@/components/AuthProvider";
import { AuthShell } from "@/components/auth/AuthShell";
import { AuthStatusBanner } from "@/components/auth/AuthStatusBanner";
import { OtpInput } from "@/components/auth/OtpInput";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api, getErrorMessage } from "@/lib/api";

export default function VerifyOtpPage() {
  const router = useRouter();
  const { adoptAuth } = useAuth();

  const [identifier, setIdentifier] = React.useState("");
  const [challengeId, setChallengeId] = React.useState<number | null>(null);
  const [destination, setDestination] = React.useState("");
  const [devCode, setDevCode] = React.useState("");
  const [code, setCode] = React.useState("");
  const [rememberMe, setRememberMe] = React.useState(true);
  const [cooldown, setCooldown] = React.useState(0);
  const [error, setError] = React.useState<string | null>(null);
  const [info, setInfo] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);

  React.useEffect(() => {
    if (cooldown <= 0) return;
    const t = window.setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => window.clearTimeout(t);
  }, [cooldown]);

  async function requestCode(event?: React.FormEvent) {
    event?.preventDefault();
    if (busy || !identifier.trim()) {
      if (!identifier.trim()) setError("Enter your email or phone number.");
      return;
    }
    setBusy(true);
    setError(null);
    setInfo(null);
    try {
      const res = await api.auth.requestOtp(identifier.trim());
      setChallengeId(res.challengeId);
      setDestination(res.destination);
      setDevCode(res.devCode ?? "");
      setCode("");
      setInfo(res.message);
      setCooldown(30);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function verifyCode(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !challengeId) return;
    if (code.length !== 6) {
      setError("Enter the 6-digit OTP code.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const payload = await api.auth.verifyOtp({
        challengeId,
        code,
        rememberMe,
      });
      adoptAuth(payload);
      router.replace("/dashboard");
    } catch (err) {
      setError(getErrorMessage(err));
      setBusy(false);
    }
  }

  return (
    <AuthShell
      title="OTP verification"
      subtitle="Sign in with a one-time 6-digit passcode using your email or phone number."
      footer={
        <>
          Prefer password sign-in?{" "}
          <Link
            href="/login"
            className="font-medium text-primary hover:underline hover:underline-offset-4"
          >
            Back to sign in
          </Link>
        </>
      }
    >
      {challengeId === null ? (
        <form className="space-y-4" onSubmit={(e) => void requestCode(e)} noValidate>
          {error && <AuthStatusBanner tone="error">{error}</AuthStatusBanner>}

          <div className="space-y-1.5">
            <Label htmlFor="otp-identifier" className="text-sm font-medium">
              Email or phone number
            </Label>
            <Input
              id="otp-identifier"
              type="text"
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              placeholder="you@company.com or +91 98765 43210"
              autoFocus
              disabled={busy}
              className="h-10 rounded-md bg-background text-sm"
            />
          </div>

          <Button type="submit" className="h-10 w-full rounded-md" disabled={busy}>
            {busy ? (
              <Loader2Icon className="size-4 animate-spin" />
            ) : (
              <SmartphoneIcon className="size-4" />
            )}
            {busy ? "Sending OTP…" : "Send OTP code"}
          </Button>
        </form>
      ) : (
        <form className="space-y-4" onSubmit={(e) => void verifyCode(e)} noValidate>
          {error && <AuthStatusBanner tone="error">{error}</AuthStatusBanner>}
          {info && <AuthStatusBanner tone="success">{info}</AuthStatusBanner>}
          {devCode && (
            <AuthStatusBanner tone="info">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span>
                  Local OTP code:{" "}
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

          <p className="text-xs text-muted-foreground">
            Sent to <strong className="text-foreground">{destination}</strong>.{" "}
            <button
              type="button"
              onClick={() => {
                setChallengeId(null);
                setCode("");
                setDevCode("");
                setInfo(null);
                setError(null);
              }}
              className="font-medium text-primary hover:underline"
            >
              Change
            </button>
          </p>

          <div className="space-y-1.5">
            <Label className="text-sm font-medium">Enter 6-digit OTP</Label>
            <OtpInput
              value={code}
              onChange={setCode}
              disabled={busy}
              idPrefix="otp-login"
            />
          </div>

          <label className="flex cursor-pointer items-center gap-2 text-xs text-muted-foreground select-none">
            <Checkbox
              checked={rememberMe}
              onCheckedChange={(checked) => setRememberMe(checked === true)}
              disabled={busy}
            />
            Remember this device for 30 days
          </label>

          <Button
            type="submit"
            className="h-10 w-full rounded-md"
            disabled={busy || code.length !== 6}
          >
            {busy && <Loader2Icon className="size-4 animate-spin" />}
            {busy ? "Verifying…" : "Verify & sign in"}
          </Button>

          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>Code expires in 5 minutes</span>
            <button
              type="button"
              onClick={() => void requestCode()}
              disabled={busy || cooldown > 0}
              className="font-medium text-primary hover:underline disabled:opacity-50"
            >
              {cooldown > 0 ? `Resend in ${cooldown}s` : "Resend OTP"}
            </button>
          </div>
        </form>
      )}
    </AuthShell>
  );
}
