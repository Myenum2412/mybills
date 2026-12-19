"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Loader2Icon } from "lucide-react";

import { AuthShell } from "@/components/auth/AuthShell";
import { AuthStatusBanner } from "@/components/auth/AuthStatusBanner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api, getErrorMessage } from "@/lib/api";

export default function ForgotPasswordPage() {
  const router = useRouter();
  const [email, setEmail] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const [success, setSuccess] = React.useState<string | null>(null);
  const [submitting, setSubmitting] = React.useState(false);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;
    const trimmed = email.trim().toLowerCase();
    if (!trimmed || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
      setError("Enter a valid email address.");
      return;
    }

    setSubmitting(true);
    setError(null);
    setSuccess(null);

    try {
      const res = await api.auth.forgotPassword(trimmed);
      sessionStorage.setItem(
        "mybills.pending_reset",
        JSON.stringify({
          email: trimmed,
          devCode: res.devCode ?? "",
          devToken: res.devToken ?? "",
        }),
      );
      setSuccess(res.message);
      setTimeout(() => {
        router.push(`/reset-password?email=${encodeURIComponent(trimmed)}`);
      }, 600);
    } catch (err) {
      setError(getErrorMessage(err));
      setSubmitting(false);
    }
  }

  return (
    <AuthShell
      title="Forgot password"
      subtitle="Enter your account email to receive a 6-digit reset code."
      footer={
        <>
          Remembered your password?{" "}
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
        {success && <AuthStatusBanner tone="success">{success}</AuthStatusBanner>}

        <div className="space-y-1.5">
          <Label htmlFor="fp-email" className="text-sm font-medium">
            Email address
          </Label>
          <Input
            id="fp-email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@company.com"
            autoComplete="email"
            autoFocus
            disabled={submitting}
            className="h-10 rounded-md bg-background text-sm"
          />
        </div>

        <Button type="submit" className="h-10 w-full rounded-md" disabled={submitting}>
          {submitting && <Loader2Icon className="size-4 animate-spin" />}
          {submitting ? "Sending reset code…" : "Send reset code"}
        </Button>
      </form>
    </AuthShell>
  );
}
