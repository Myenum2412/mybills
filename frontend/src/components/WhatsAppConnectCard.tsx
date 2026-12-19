"use client";

import * as React from "react";
import {
  CheckCircle2Icon,
  ExternalLinkIcon,
  Loader2Icon,
  MessageCircleIcon,
  PowerOffIcon,
  QrCodeIcon,
  RefreshCwIcon,
  SmartphoneIcon,
} from "lucide-react";

import { useApp } from "@/components/AppProvider";
import { useAuth } from "@/components/AuthProvider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  loadWhatsAppSettings,
  normalizeWhatsAppPhone,
  saveWhatsAppSettings,
} from "@/lib/whatsapp-config";

type WhatsAppState =
  | "disconnected"
  | "initializing"
  | "qr"
  | "authenticated"
  | "ready"
  | "error";

interface WhatsAppStatus {
  state: WhatsAppState;
  qrDataUrl: string | null;
  connectedName: string | null;
  connectedNumber: string | null;
  error: string | null;
  updatedAt: string;
}

const STATE_BADGE: Record<
  WhatsAppState,
  { label: string; variant: "default" | "secondary" | "outline" | "destructive" }
> = {
  disconnected: { label: "Disconnected", variant: "outline" },
  initializing: { label: "Starting…", variant: "secondary" },
  qr: { label: "Waiting for scan", variant: "secondary" },
  authenticated: { label: "Authenticated", variant: "secondary" },
  ready: { label: "Connected", variant: "default" },
  error: { label: "Error", variant: "destructive" },
};

function WhatsAppAutoSendPanel({ orgId }: { orgId: number }) {
  const { notify } = useApp();
  const [settings, setSettings] = React.useState(() =>
    loadWhatsAppSettings(orgId),
  );
  const [phoneError, setPhoneError] = React.useState<string | null>(null);

  function updateAutoSend(checked: boolean) {
    const next = { ...settings, autoSendOnCreate: checked };
    setSettings(next);
    saveWhatsAppSettings(orgId, next);
    notify(
      checked
        ? "Auto-send on invoice creation enabled"
        : "Auto-send on invoice creation disabled",
    );
  }

  function saveDefaultPhone() {
    const trimmed = settings.defaultPhone.trim();
    if (trimmed && !normalizeWhatsAppPhone(trimmed)) {
      setPhoneError(
        "Enter a valid WhatsApp number (10 digits or with country code).",
      );
      return;
    }
    setPhoneError(null);
    const next = { ...settings, defaultPhone: trimmed };
    setSettings(next);
    saveWhatsAppSettings(orgId, next);
    notify(
      trimmed
        ? "Default WhatsApp number saved"
        : "Default WhatsApp number cleared",
    );
  }

  return (
    <div className="mt-5 border-t border-border pt-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="max-w-xl">
          <h3 className="text-sm font-semibold text-foreground">
            Automatic invoice sending
          </h3>
          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
            When enabled, newly created invoices are sent automatically through
            your linked WhatsApp session. Set a default recipient below, or pick
            a customer with a phone number when creating an invoice.
          </p>
        </div>
        <label className="inline-flex cursor-pointer items-center gap-2.5 text-sm font-medium text-foreground">
          <input
            type="checkbox"
            className="size-4 accent-primary"
            checked={settings.autoSendOnCreate}
            onChange={(e) => updateAutoSend(e.target.checked)}
          />
          Auto-send new invoices
        </label>
      </div>

      <div className="mt-4 flex flex-col gap-2 sm:max-w-md sm:flex-row sm:items-end">
        <div className="flex-1 space-y-1.5">
          <Label htmlFor="wa-default-phone" className="text-xs">
            Default recipient WhatsApp number
          </Label>
          <Input
            id="wa-default-phone"
            type="tel"
            inputMode="tel"
            placeholder="+91 98765 43210"
            value={settings.defaultPhone}
            onChange={(e) => {
              setPhoneError(null);
              setSettings((prev) => ({
                ...prev,
                defaultPhone: e.target.value,
              }));
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                saveDefaultPhone();
              }
            }}
            aria-invalid={Boolean(phoneError)}
          />
        </div>
        <Button type="button" variant="outline" size="sm" onClick={saveDefaultPhone}>
          Save number
        </Button>
      </div>
      {phoneError && (
        <p className="mt-1.5 text-xs text-destructive" role="alert">
          {phoneError}
        </p>
      )}
    </div>
  );
}

export function WhatsAppConnectCard() {
  const { notify } = useApp();
  const { auth } = useAuth();
  const orgId = auth?.activeOrgId ?? auth?.organizations[0]?.id ?? 0;
  const [status, setStatus] = React.useState<WhatsAppStatus>({
    state: "disconnected",
    qrDataUrl: null,
    connectedName: null,
    connectedNumber: null,
    error: null,
    updatedAt: "",
  });
  const [busy, setBusy] = React.useState(false);

  const loadStatus = React.useCallback(async () => {
    try {
      const res = await fetch("/api/whatsapp/status", {
        cache: "no-store",
        credentials: "same-origin",
      });
      if (!res.ok) return;
      const data = (await res.json()) as WhatsAppStatus;
      setStatus(data);
    } catch {
      // Keep last known status when transient fetch fails.
    }
  }, []);

  React.useEffect(() => {
    let cancelled = false;
    fetch("/api/whatsapp/status", {
      cache: "no-store",
      credentials: "same-origin",
    })
      .then((res) => (res.ok ? (res.json() as Promise<WhatsAppStatus>) : null))
      .then((data) => {
        if (!cancelled && data) setStatus(data);
      })
      .catch(() => {
        // Keep last known status when transient fetch fails.
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Poll while WhatsApp Web client is starting, displaying QR, or authenticating.
  React.useEffect(() => {
    const active =
      status.state === "initializing" ||
      status.state === "qr" ||
      status.state === "authenticated";
    if (!active) return;
    const timer = window.setInterval(() => {
      void loadStatus();
    }, 2000);
    return () => window.clearInterval(timer);
  }, [status.state, loadStatus]);

  async function handleConnect() {
    if (busy) return;
    setBusy(true);
    try {
      const res = await fetch("/api/whatsapp/connect", {
        method: "POST",
        credentials: "same-origin",
      });
      const data = (await res.json()) as WhatsAppStatus & { error?: string };
      if (!res.ok) {
        notify(data.error || "Failed to start WhatsApp connection", "error");
        return;
      }
      setStatus(data);
    } catch {
      notify("Couldn't reach the WhatsApp service", "error");
    } finally {
      setBusy(false);
    }
  }

  async function handleDisconnect() {
    if (busy) return;
    setBusy(true);
    try {
      const res = await fetch("/api/whatsapp/disconnect", {
        method: "POST",
        credentials: "same-origin",
      });
      const data = (await res.json()) as WhatsAppStatus & { error?: string };
      if (!res.ok) {
        notify(data.error || "Failed to disconnect WhatsApp", "error");
        return;
      }
      setStatus(data);
      notify("WhatsApp disconnected");
    } catch {
      notify("Couldn't disconnect WhatsApp", "error");
    } finally {
      setBusy(false);
    }
  }

  const badge = STATE_BADGE[status.state];
  const isWaiting =
    status.state === "initializing" || status.state === "authenticated";
  const isConnected = status.state === "ready";
  const hasQr = status.state === "qr" && Boolean(status.qrDataUrl);

  return (
    <section
      className="card mt-4 p-5 sm:p-6"
      aria-label="WhatsApp integration"
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <span className="stat-icon tone-green">
            <MessageCircleIcon className="size-[17px]" />
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-[15.5px] font-semibold text-foreground">
                WhatsApp connection
              </h2>
              <Badge variant={badge.variant}>{badge.label}</Badge>
            </div>
            <p className="mt-1 text-[13px] leading-relaxed text-muted-foreground">
              Link your WhatsApp account by scanning a QR code, powered by{" "}
              <a
                href="https://wwebjs.dev/"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 font-medium text-primary hover:underline hover:underline-offset-4"
              >
                whatsapp-web.js
                <ExternalLinkIcon className="size-3.5" aria-hidden="true" />
              </a>
              .
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void loadStatus()}
            disabled={busy}
          >
            <RefreshCwIcon className="size-3.5" aria-hidden="true" />
            Refresh
          </Button>
          {status.state === "disconnected" || status.state === "error" ? (
            <Button
              type="button"
              size="sm"
              onClick={() => void handleConnect()}
              disabled={busy}
            >
              {busy ? (
                <Loader2Icon className="size-3.5 animate-spin" />
              ) : (
                <QrCodeIcon className="size-3.5" />
              )}
              Connect WhatsApp
            </Button>
          ) : (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void handleDisconnect()}
              disabled={busy}
              className="text-destructive hover:bg-destructive/10 hover:text-destructive"
            >
              {busy ? (
                <Loader2Icon className="size-3.5 animate-spin" />
              ) : (
                <PowerOffIcon className="size-3.5" />
              )}
              Disconnect
            </Button>
          )}
        </div>
      </div>

      {status.error && (
        <div className="inline-error mt-4" role="alert">
          <span>{status.error}</span>
        </div>
      )}

      <div className="mt-5 grid gap-5 border-t border-border pt-5 lg:grid-cols-[auto_1fr] lg:items-center">
        <div className="mx-auto flex size-[220px] shrink-0 items-center justify-center overflow-hidden rounded-xl border border-border bg-white p-2 shadow-2xs lg:mx-0">
          {hasQr && status.qrDataUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={status.qrDataUrl}
              alt="Scan this QR code with WhatsApp to link your device"
              className="size-full object-contain"
            />
          ) : isConnected ? (
            <div className="flex flex-col items-center gap-2 text-center">
              <CheckCircle2Icon className="size-10 text-[var(--green-700)]" />
              <span className="text-sm font-semibold text-foreground">
                {status.connectedName || "Connected"}
              </span>
              {status.connectedNumber && (
                <span className="font-mono text-xs text-muted-foreground">
                  +{status.connectedNumber}
                </span>
              )}
            </div>
          ) : isWaiting ? (
            <div className="flex flex-col items-center gap-2.5 px-4 text-center text-muted-foreground">
              <Loader2Icon className="size-7 animate-spin text-primary" />
              <span className="text-xs leading-snug">
                {status.state === "authenticated"
                  ? "Authenticated — loading your session…"
                  : "Launching WhatsApp Web and generating QR code…"}
              </span>
            </div>
          ) : (
            <div className="flex flex-col items-center gap-2 px-4 text-center text-muted-foreground">
              <QrCodeIcon className="size-9 opacity-45" />
              <span className="text-xs leading-snug">
                Click <strong>Connect WhatsApp</strong> to generate a QR code
              </span>
            </div>
          )}
        </div>

        <div className="space-y-3">
          <div className="flex items-center gap-2 text-sm font-medium text-foreground">
            <SmartphoneIcon className="size-4 text-muted-foreground" />
            How to connect
          </div>
          <ol className="list-decimal space-y-1.5 pl-5 text-sm text-muted-foreground">
            <li>
              Click <strong className="text-foreground">Connect WhatsApp</strong>{" "}
              to start the session and generate your QR code.
            </li>
            <li>Open WhatsApp on your phone.</li>
            <li>
              Go to <strong className="text-foreground">Settings</strong> (or
              menu) → <strong className="text-foreground">Linked devices</strong>{" "}
              → <strong className="text-foreground">Link a device</strong>.
            </li>
            <li>Point your phone camera at the QR code on the left.</li>
          </ol>
          <p className="text-xs text-muted-foreground">
            Session data is stored locally on the server (
            <code className="font-mono text-[11px]">.run/wwebjs_auth</code>).
            This panel refreshes automatically while connecting or waiting for a
            scan.
          </p>
        </div>
      </div>

      {orgId > 0 && <WhatsAppAutoSendPanel key={orgId} orgId={orgId} />}
    </section>
  );
}
