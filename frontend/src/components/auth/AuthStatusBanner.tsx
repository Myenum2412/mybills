"use client";

import { AlertCircleIcon, CheckCircle2Icon, InfoIcon } from "lucide-react";

export function AuthStatusBanner({
  tone,
  children,
}: {
  tone: "error" | "success" | "info";
  children: React.ReactNode;
}) {
  const styles =
    tone === "error"
      ? "border-destructive/30 bg-destructive/10 text-destructive"
      : tone === "success"
        ? "border-emerald-700/25 bg-emerald-50 text-emerald-900"
        : "border-border bg-muted/60 text-foreground";

  const Icon =
    tone === "error"
      ? AlertCircleIcon
      : tone === "success"
        ? CheckCircle2Icon
        : InfoIcon;

  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={`flex items-start gap-2.5 rounded-md border px-3 py-2.5 text-sm leading-snug ${styles}`}
    >
      <Icon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}
