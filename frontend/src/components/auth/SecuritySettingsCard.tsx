"use client";

import * as React from "react";
import { ShieldCheckIcon, Loader2Icon } from "lucide-react";

import { useApp } from "@/components/AppProvider";
import { useAuth } from "@/components/AuthProvider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { api, getErrorMessage } from "@/lib/api";

export function SecuritySettingsCard() {
  const { auth, adoptAuth } = useAuth();
  const { notify } = useApp();
  const [busy, setBusy] = React.useState(false);

  if (!auth) return null;

  const { user, sessionExpiresAt } = auth;
  const expiryLabel = sessionExpiresAt
    ? new Date(sessionExpiresAt).toLocaleString("en-IN", {
        dateStyle: "medium",
        timeStyle: "short",
      })
    : "—";

  async function toggleTwoFactor() {
    if (busy) return;
    setBusy(true);
    try {
      const next = !user.twoFactorEnabled;
      const payload = await api.auth.toggleTwoFactor(next);
      adoptAuth(payload);
      notify(
        next
          ? "Two-factor authentication enabled"
          : "Two-factor authentication disabled",
      );
    } catch (err) {
      notify(getErrorMessage(err), "error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section
      className="card mt-4 p-5 sm:p-6"
      aria-label="Account security settings"
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <span className="stat-icon tone-green">
            <ShieldCheckIcon className="size-[17px]" />
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-[15.5px] font-semibold text-foreground">
                Account security &amp; 2FA
              </h2>
              <Badge variant={user.twoFactorEnabled ? "default" : "outline"}>
                {user.twoFactorEnabled ? "2FA enabled" : "2FA off"}
              </Badge>
              <Badge variant={user.emailVerified ? "secondary" : "outline"}>
                {user.emailVerified ? "Email verified" : "Email unverified"}
              </Badge>
            </div>
            <p className="mt-1 text-[13px] leading-relaxed text-muted-foreground">
              Protect sign-ins with a 6-digit two-factor verification code.
              Current session expires {expiryLabel}.
            </p>
          </div>
        </div>

        <Button
          type="button"
          variant={user.twoFactorEnabled ? "outline" : "default"}
          size="sm"
          onClick={() => void toggleTwoFactor()}
          disabled={busy}
        >
          {busy && <Loader2Icon className="size-3.5 animate-spin" />}
          {user.twoFactorEnabled ? "Disable 2FA" : "Enable 2FA"}
        </Button>
      </div>
    </section>
  );
}
