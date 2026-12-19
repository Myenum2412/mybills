"use client";

import * as React from "react";
import Link from "next/link";
import { CheckCircle2Icon, LockIcon, ShieldCheckIcon } from "lucide-react";

const SECURITY_POINTS = [
  {
    icon: ShieldCheckIcon,
    title: "Multi-factor security",
    detail: "Email verification, OTP sign-in, and two-factor protection.",
  },
  {
    icon: LockIcon,
    title: "Session & token rotation",
    detail: "Argon2id hashing with HttpOnly session and refresh cookies.",
  },
  {
    icon: CheckCircle2Icon,
    title: "Flexible role access",
    detail: "Owner, General Admin, Admin, Manager, Staff, and custom roles.",
  },
];

export function AuthShell({
  title,
  subtitle,
  children,
  footer,
}: {
  title: string;
  subtitle: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
}) {
  return (
    <div className="grid min-h-svh bg-background lg:grid-cols-[minmax(0,1fr)_minmax(420px,46%)]">
      {/* Left: Form panel */}
      <main className="flex flex-col px-6 py-6 sm:px-10 md:px-12 lg:py-8">
        <div className="flex items-center justify-between gap-4">
          <Link
            href="/login"
            className="text-base font-semibold tracking-tight text-foreground"
          >
            MyBills
          </Link>
          <nav
            aria-label="Authentication navigation"
            className="flex items-center gap-4 text-xs font-medium text-muted-foreground"
          >
            <Link
              href="/login"
              className="transition-colors hover:text-foreground"
            >
              Sign in
            </Link>
            <Link
              href="/register"
              className="transition-colors hover:text-foreground"
            >
              Create account
            </Link>
          </nav>
        </div>

        <div className="flex flex-1 items-center justify-center py-8 sm:py-10">
          <div className="w-full max-w-[420px]">
            <div className="mb-7 space-y-1.5">
              <h1 className="text-[28px] leading-tight font-semibold tracking-[-0.02em] text-foreground">
                {title}
              </h1>
              <p className="text-sm leading-relaxed text-muted-foreground">
                {subtitle}
              </p>
            </div>

            {children}

            {footer && (
              <div className="mt-6 border-t border-border pt-5 text-center text-sm text-muted-foreground">
                {footer}
              </div>
            )}
          </div>
        </div>

        <p className="text-center text-xs text-muted-foreground lg:text-left">
          Protected workspace access · Encrypted session management
        </p>
      </main>

      {/* Right: Corporate branding panel */}
      <aside
        className="hidden border-l border-border bg-[#0d2a20] text-[#f3f2ed] lg:flex lg:flex-col lg:justify-between lg:p-12 xl:p-16"
        aria-label="Workspace overview"
      >
        <p className="text-[11px] font-medium uppercase tracking-[0.2em] text-[#9ec0ac]">
          Enterprise Workspace
        </p>

        <div className="max-w-md space-y-6">
          <h2
            className="text-4xl leading-[1.08] font-normal tracking-[-0.01em] text-[#f7f4ec] xl:text-[46px]"
            style={{ fontFamily: "var(--font-display)" }}
          >
            Secure financial operations for every team.
          </h2>
          <p className="text-sm leading-relaxed text-[#cfe4d8]/85">
            Manage invoices, quotations, customers, inventory, petty cash, and
            reports from one unified workspace with granular role permissions.
          </p>

          <ul className="space-y-4 border-t border-white/15 pt-6">
            {SECURITY_POINTS.map(({ icon: Icon, title: ptTitle, detail }) => (
              <li key={ptTitle} className="flex items-start gap-3">
                <Icon
                  className="mt-0.5 size-4 shrink-0 text-[#9ec0ac]"
                  aria-hidden="true"
                />
                <div>
                  <p className="text-sm font-medium text-[#f7f4ec]">
                    {ptTitle}
                  </p>
                  <p className="mt-0.5 text-xs leading-relaxed text-[#cfe4d8]/75">
                    {detail}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        </div>

        <div className="flex items-center justify-between border-t border-white/15 pt-5 text-xs text-[#9ec0ac]">
          <span>Role-based access control</span>
          <span>HttpOnly sessions</span>
        </div>
      </aside>
    </div>
  );
}
