"use client";

import Link from "next/link";

import { AuthShell } from "@/components/auth/AuthShell";
import { LoginForm } from "@/components/login-form";

export default function LoginPage() {
  return (
    <AuthShell
      title="Sign in to your account"
      subtitle="Enter your credentials to access your organization workspace."
      footer={
        <>
          Don&apos;t have an account?{" "}
          <Link
            href="/register"
            className="font-medium text-primary hover:underline hover:underline-offset-4"
          >
            Create account
          </Link>
        </>
      }
    >
      <LoginForm />
    </AuthShell>
  );
}
