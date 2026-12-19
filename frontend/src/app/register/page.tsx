"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Loader2Icon } from "lucide-react";

import { AuthShell } from "@/components/auth/AuthShell";
import { AuthStatusBanner } from "@/components/auth/AuthStatusBanner";
import { GoogleSignInButton } from "@/components/auth/GoogleSignInButton";
import { PasswordField } from "@/components/auth/PasswordField";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api, ApiError, getErrorMessage } from "@/lib/api";

export default function RegisterPage() {
  const router = useRouter();
  const [name, setName] = React.useState("");
  const [orgName, setOrgName] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [phone, setPhone] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [confirmPassword, setConfirmPassword] = React.useState("");
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [formError, setFormError] = React.useState<string | null>(null);
  const [submitting, setSubmitting] = React.useState(false);

  function validate(): Record<string, string> {
    const next: Record<string, string> = {};
    if (!name.trim()) next.name = "Full name is required";
    if (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      next.email = "Enter a valid email address";
    }
    if (phone.trim()) {
      const digits = phone.replace(/\D/g, "");
      if (digits.length < 10 || digits.length > 15) {
        next.phone = "Enter a valid phone number (10–15 digits)";
      }
    }
    if (password.length < 8) {
      next.password = "Use at least 8 characters";
    }
    if (confirmPassword !== password) {
      next.confirmPassword = "Passwords do not match";
    }
    return next;
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;
    const validation = validate();
    if (Object.keys(validation).length > 0) {
      setErrors(validation);
      setFormError(null);
      return;
    }

    setSubmitting(true);
    setErrors({});
    setFormError(null);

    try {
      const res = await api.auth.register({
        name: name.trim(),
        email: email.trim().toLowerCase(),
        phone: phone.trim(),
        orgName: orgName.trim(),
        password,
        confirmPassword,
      });
      sessionStorage.setItem(
        "mybills.pending_verify",
        JSON.stringify({
          email: res.email,
          devCode: res.devCode ?? "",
          devToken: res.devToken ?? "",
        }),
      );
      router.push(`/verify-email?email=${encodeURIComponent(res.email)}`);
    } catch (err) {
      if (err instanceof ApiError && err.field) {
        setErrors({ [err.field]: err.message });
      } else {
        setFormError(getErrorMessage(err));
      }
      setSubmitting(false);
    }
  }

  return (
    <AuthShell
      title="Create your account"
      subtitle="Set up your workspace with secure email verification."
      footer={
        <>
          Already have an account?{" "}
          <Link
            href="/login"
            className="font-medium text-primary hover:underline hover:underline-offset-4"
          >
            Sign in
          </Link>
        </>
      }
    >
      <form className="space-y-4" onSubmit={handleSubmit} noValidate>
        {formError && <AuthStatusBanner tone="error">{formError}</AuthStatusBanner>}

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="reg-name" className="text-sm font-medium">
              Full name
            </Label>
            <Input
              id="reg-name"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (errors.name) setErrors((p) => ({ ...p, name: "" }));
              }}
              placeholder="Your name"
              autoComplete="name"
              disabled={submitting}
              aria-invalid={Boolean(errors.name)}
              className="h-10 rounded-md bg-background text-sm"
            />
            {errors.name && (
              <p className="text-xs text-destructive" role="alert">
                {errors.name}
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="reg-org" className="text-sm font-medium">
              Organization <span className="text-muted-foreground">(optional)</span>
            </Label>
            <Input
              id="reg-org"
              value={orgName}
              onChange={(e) => setOrgName(e.target.value)}
              placeholder="Company name"
              autoComplete="organization"
              disabled={submitting}
              className="h-10 rounded-md bg-background text-sm"
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="reg-email" className="text-sm font-medium">
            Email address
          </Label>
          <Input
            id="reg-email"
            type="email"
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              if (errors.email) setErrors((p) => ({ ...p, email: "" }));
            }}
            placeholder="you@company.com"
            autoComplete="email"
            disabled={submitting}
            aria-invalid={Boolean(errors.email)}
            className="h-10 rounded-md bg-background text-sm"
          />
          {errors.email && (
            <p className="text-xs text-destructive" role="alert">
              {errors.email}
            </p>
          )}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="reg-phone" className="text-sm font-medium">
            Phone number <span className="text-muted-foreground">(optional)</span>
          </Label>
          <Input
            id="reg-phone"
            type="tel"
            inputMode="tel"
            value={phone}
            onChange={(e) => {
              setPhone(e.target.value);
              if (errors.phone) setErrors((p) => ({ ...p, phone: "" }));
            }}
            placeholder="+91 98765 43210"
            autoComplete="tel"
            disabled={submitting}
            aria-invalid={Boolean(errors.phone)}
            className="h-10 rounded-md bg-background text-sm"
          />
          {errors.phone && (
            <p className="text-xs text-destructive" role="alert">
              {errors.phone}
            </p>
          )}
        </div>

        <PasswordField
          id="reg-password"
          label="Password"
          value={password}
          onChange={(next) => {
            setPassword(next);
            if (errors.password) setErrors((p) => ({ ...p, password: "" }));
          }}
          placeholder="Minimum 8 characters"
          autoComplete="new-password"
          showStrength
          disabled={submitting}
          error={errors.password}
          required
        />

        <PasswordField
          id="reg-confirm"
          label="Confirm password"
          value={confirmPassword}
          onChange={(next) => {
            setConfirmPassword(next);
            if (errors.confirmPassword) {
              setErrors((p) => ({ ...p, confirmPassword: "" }));
            }
          }}
          placeholder="Re-enter password"
          autoComplete="new-password"
          disabled={submitting}
          error={
            confirmPassword && confirmPassword !== password
              ? "Passwords do not match"
              : errors.confirmPassword
          }
          required
        />

        <Button type="submit" className="h-10 w-full rounded-md" disabled={submitting}>
          {submitting && <Loader2Icon className="size-4 animate-spin" />}
          {submitting ? "Creating account…" : "Create account"}
        </Button>

        <GoogleSignInButton
          rememberMe
          onSuccess={() => router.replace("/dashboard")}
          onError={(msg) => setFormError(msg)}
        />
      </form>
    </AuthShell>
  );
}
