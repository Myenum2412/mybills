"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowLeft, Printer } from "lucide-react";

import { Button } from "@/components/ui/button";

export function ViewRecordLayout({
  eyebrow,
  title,
  subtitle,
  backHref,
  backLabel,
  badge,
  actions,
  children,
}: {
  eyebrow: string;
  title: string;
  subtitle?: string;
  backHref: string;
  backLabel: string;
  badge?: React.ReactNode;
  actions?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="page flex min-h-[calc(100svh-5.5rem)] flex-1 flex-col">
      <header className="no-print mb-5 flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <p className="eyebrow">{eyebrow}</p>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1
              className="text-[clamp(28px,3.6vw,40px)] leading-[1.05] font-normal tracking-[-0.01em] break-words"
              style={{ fontFamily: "var(--font-display)" }}
            >
              {title}
            </h1>
            {badge}
          </div>
          {subtitle && <p className="page-sub">{subtitle}</p>}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" variant="outline" size="sm" asChild>
            <Link href={backHref}>
              <ArrowLeft className="size-3.5" aria-hidden="true" />
              {backLabel}
            </Link>
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => window.print()}
          >
            <Printer className="size-3.5" aria-hidden="true" />
            Print
          </Button>
          {actions}
        </div>
      </header>

      <div className="flex flex-1 flex-col gap-5">{children}</div>
    </div>
  );
}

export function DetailSection({
  title,
  children,
  className = "",
}: {
  title: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section
      className={`w-full min-w-0 rounded-lg border border-border bg-card shadow-[var(--shadow-card)] ${className}`}
    >
      <div className="border-b border-border px-5 py-3.5">
        <h2 className="text-sm font-semibold text-foreground">{title}</h2>
      </div>
      <dl className="grid gap-x-6 gap-y-5 p-5 sm:grid-cols-2 lg:grid-cols-3">
        {children}
      </dl>
    </section>
  );
}

export function DetailItem({
  label,
  value,
  mono = false,
  fullWidth = false,
}: {
  label: string;
  value?: React.ReactNode;
  mono?: boolean;
  fullWidth?: boolean;
}) {
  const empty =
    value === undefined || value === null || (typeof value === "string" && !value.trim());
  return (
    <div className={fullWidth ? "sm:col-span-2 lg:col-span-3" : "min-w-0"}>
      <dt className="text-[11px] font-medium uppercase tracking-[0.06em] text-muted-foreground">
        {label}
      </dt>
      <dd
        className={`mt-1 text-sm leading-relaxed text-foreground break-words ${
          mono ? "font-mono text-[13px]" : ""
        }`}
      >
        {empty ? <span className="text-muted-foreground">—</span> : value}
      </dd>
    </div>
  );
}
