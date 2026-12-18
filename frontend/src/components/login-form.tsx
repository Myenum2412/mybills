"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { cn } from "cn";

import { useAuth } from "@/components/AuthProvider";
import { Button } from "@/components/ui/button";
import {
  Field,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { getErrorMessage } from "@/lib/api";

export const DEMO_EMAIL = "demo@mybills.app";
export const DEMO_PASSWORD = "mybills123";

export function LoginForm({
  className,
  ...props
}: React.ComponentProps<"form">) {
  const router = useRouter();
  const { login } = useAuth();
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const [submitting, setSubmitting] = React.useState(false);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      setError("Enter your email and password.");
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      await login(trimmedEmail, password);
      router.replace("/dashboard");
    } catch (error) {
      setError(getErrorMessage(error));
      setSubmitting(false);
    }
  }

  function fillDemo() {
    setEmail(DEMO_EMAIL);
    setPassword(DEMO_PASSWORD);
    setError(null);
  }

  return (
    <form
      className={cn("flex flex-col gap-6", className)}
      onSubmit={handleSubmit}
      noValidate
      {...props}
    >
      <FieldGroup>
        <div className="flex flex-col items-center gap-1.5 text-center">
          <h1 className="text-2xl font-semibold tracking-tight">
            Welcome back
          </h1>
          <p className="text-sm text-balance text-muted-foreground">
            Sign in to MyBills to keep your bills on track
          </p>
        </div>
        <Field>
          <FieldLabel htmlFor="login-email">Email</FieldLabel>
          <Input
            id="login-email"
            name="email"
            type="email"
            placeholder="you@example.com"
            autoComplete="email"
            autoFocus
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            disabled={submitting}
            aria-invalid={Boolean(error)}
            className="h-10 bg-background"
          />
        </Field>
        <Field>
          <FieldLabel htmlFor="login-password">Password</FieldLabel>
          <Input
            id="login-password"
            name="password"
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            disabled={submitting}
            aria-invalid={Boolean(error)}
            className="h-10 bg-background"
          />
        </Field>
        <Field>
          {error ? (
            <p
              role="alert"
              className="rounded-lg border border-destructive/25 bg-destructive/10 px-3 py-2 text-sm leading-snug text-destructive"
            >
              {error}
            </p>
          ) : null}
          <Button
            type="submit"
            className="h-10 w-full"
            disabled={submitting}
          >
            {submitting ? "Signing in…" : "Sign in"}
          </Button>
        </Field>
        <div className="rounded-xl border border-border bg-accent/45 px-4 py-3">
          <div className="flex items-center justify-between gap-3">
            <span className="text-sm font-medium text-foreground">
              Demo account
            </span>
            <button
              type="button"
              onClick={fillDemo}
              disabled={submitting}
              className="text-xs font-semibold text-primary underline-offset-4 hover:underline disabled:opacity-50"
            >
              Use demo
            </button>
          </div>
          <p className="mt-1 font-mono text-xs text-muted-foreground">
            {DEMO_EMAIL} · {DEMO_PASSWORD}
          </p>
        </div>
      </FieldGroup>
    </form>
  );
}
