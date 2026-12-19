import fs from "node:fs";
import path from "node:path";
import QRCode from "qrcode";
import { Client, LocalAuth } from "whatsapp-web.js";

import { normalizeWhatsAppPhone } from "@/lib/whatsapp-config";

export class WhatsAppSendError extends Error {
  status: number;
  constructor(message: string, status = 500) {
    super(message);
    this.name = "WhatsAppSendError";
    this.status = status;
  }
}

export type WhatsAppState =
  | "disconnected"
  | "initializing"
  | "qr"
  | "authenticated"
  | "ready"
  | "error";

export interface WhatsAppStatusPayload {
  state: WhatsAppState;
  qrDataUrl: string | null;
  connectedName: string | null;
  connectedNumber: string | null;
  error: string | null;
  updatedAt: string;
}

interface ManagerInternal {
  client: Client | null;
  state: WhatsAppState;
  qrDataUrl: string | null;
  connectedName: string | null;
  connectedNumber: string | null;
  error: string | null;
  updatedAt: string;
  initializing: boolean;
}

const globalForWhatsApp = globalThis as typeof globalThis & {
  __mybillsWhatsApp?: ManagerInternal;
};

function getManager(): ManagerInternal {
  if (!globalForWhatsApp.__mybillsWhatsApp) {
    globalForWhatsApp.__mybillsWhatsApp = {
      client: null,
      state: "disconnected",
      qrDataUrl: null,
      connectedName: null,
      connectedNumber: null,
      error: null,
      updatedAt: new Date().toISOString(),
      initializing: false,
    };
  }
  return globalForWhatsApp.__mybillsWhatsApp;
}

function setStatus(patch: Partial<Omit<ManagerInternal, "client">>) {
  const m = getManager();
  Object.assign(m, patch);
  m.updatedAt = new Date().toISOString();
}

function resolveChromePath(): string | undefined {
  const candidates = [
    process.env.CHROME_PATH,
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
    "/usr/bin/google-chrome",
  ];
  for (const candidate of candidates) {
    if (candidate && fs.existsSync(candidate)) {
      return candidate;
    }
  }
  return undefined;
}

function authDataPath(): string {
  return path.resolve(process.cwd(), "..", ".run", "wwebjs_auth");
}

export function getWhatsAppStatus(): WhatsAppStatusPayload {
  const m = getManager();
  return {
    state: m.state,
    qrDataUrl: m.qrDataUrl,
    connectedName: m.connectedName,
    connectedNumber: m.connectedNumber,
    error: m.error,
    updatedAt: m.updatedAt,
  };
}

export async function connectWhatsApp(): Promise<WhatsAppStatusPayload> {
  const m = getManager();
  if (
    m.initializing ||
    m.state === "initializing" ||
    m.state === "qr" ||
    m.state === "authenticated" ||
    m.state === "ready"
  ) {
    return getWhatsAppStatus();
  }

  m.initializing = true;
  setStatus({
    state: "initializing",
    qrDataUrl: null,
    connectedName: null,
    connectedNumber: null,
    error: null,
  });

  if (m.client) {
    try {
      await m.client.destroy();
    } catch {
      // Ignore cleanup errors from a stale browser instance.
    }
    m.client = null;
  }

  const executablePath = resolveChromePath();
  const dataPath = authDataPath();
  fs.mkdirSync(dataPath, { recursive: true });

  const client = new Client({
    authStrategy: new LocalAuth({
      clientId: "mybills",
      dataPath,
    }),
    puppeteer: {
      headless: true,
      ...(executablePath ? { executablePath } : {}),
      args: [
        "--no-sandbox",
        "--disable-setuid-sandbox",
        "--disable-dev-shm-usage",
        "--disable-gpu",
      ],
    },
  });

  m.client = client;

  client.on("qr", async (qr: string) => {
    try {
      const qrDataUrl = await QRCode.toDataURL(qr, {
        width: 280,
        margin: 2,
        color: {
          dark: "#0d2a20",
          light: "#ffffff",
        },
      });
      setStatus({ state: "qr", qrDataUrl, error: null });
    } catch (err) {
      setStatus({
        state: "error",
        qrDataUrl: null,
        error:
          err instanceof Error ? err.message : "Failed to render QR code",
      });
    }
  });

  client.on("authenticated", () => {
    setStatus({ state: "authenticated", qrDataUrl: null, error: null });
  });

  client.on("auth_failure", (message: string) => {
    setStatus({
      state: "error",
      qrDataUrl: null,
      error: message || "WhatsApp authentication failed",
      initializing: false,
    });
  });

  client.on("ready", () => {
    const info = client.info;
    setStatus({
      state: "ready",
      qrDataUrl: null,
      connectedName: info?.pushname || "WhatsApp User",
      connectedNumber: info?.wid?.user || null,
      error: null,
      initializing: false,
    });
  });

  client.on("disconnected", (reason: string) => {
    m.client = null;
    setStatus({
      state: "disconnected",
      qrDataUrl: null,
      connectedName: null,
      connectedNumber: null,
      error: reason ? `Disconnected: ${reason}` : null,
      initializing: false,
    });
  });

  client
    .initialize()
    .then(() => {
      m.initializing = false;
    })
    .catch((err: unknown) => {
      m.client = null;
      setStatus({
        state: "error",
        qrDataUrl: null,
        error:
          err instanceof Error
            ? err.message
            : "Failed to start WhatsApp Web client",
        initializing: false,
      });
    });

  return getWhatsAppStatus();
}

export async function disconnectWhatsApp(): Promise<WhatsAppStatusPayload> {
  const m = getManager();
  const client = m.client;
  m.client = null;
  m.initializing = false;

  if (client) {
    try {
      await client.logout();
    } catch {
      // Logout can fail if not yet authenticated; still destroy the browser.
    }
    try {
      await client.destroy();
    } catch {
      // Ignore destroy errors.
    }
  }

  try {
    fs.rmSync(authDataPath(), { recursive: true, force: true });
  } catch {
    // Ignore filesystem cleanup errors.
  }

  setStatus({
    state: "disconnected",
    qrDataUrl: null,
    connectedName: null,
    connectedNumber: null,
    error: null,
    initializing: false,
  });

  return getWhatsAppStatus();
}

export async function sendWhatsAppMessage(
  phone: string,
  message: string,
): Promise<{ to: string; messageId: string | null }> {
  const m = getManager();
  if (m.state !== "ready" || !m.client) {
    throw new WhatsAppSendError(
      "WhatsApp is not connected. Link it in Settings first.",
      409,
    );
  }

  const normalized = normalizeWhatsAppPhone(phone);
  if (!normalized) {
    throw new WhatsAppSendError(
      "Enter a valid WhatsApp number (10 digits or with country code).",
      400,
    );
  }

  const text = message.trim();
  if (!text) {
    throw new WhatsAppSendError("Message text is required.", 400);
  }

  let chatId = `${normalized}@c.us`;
  try {
    const numberId = await m.client.getNumberId(normalized);
    if (!numberId) {
      throw new WhatsAppSendError(
        `+${normalized} is not registered on WhatsApp.`,
        400,
      );
    }
    chatId = numberId._serialized;
  } catch (err) {
    if (err instanceof WhatsAppSendError) {
      throw err;
    }
    // Some whatsapp-web.js builds fail inside getNumberId; fall back to @c.us.
  }

  try {
    const sent = await m.client.sendMessage(chatId, text);
    return {
      to: normalized,
      messageId: sent?.id?._serialized ?? null,
    };
  } catch (err) {
    throw new WhatsAppSendError(
      err instanceof Error ? err.message : "Failed to send WhatsApp message.",
      500,
    );
  }
}

export async function requireSession(cookieHeader: string | null): Promise<boolean> {
  if (!cookieHeader) return false;
  const backendUrl = (
    process.env.BACKEND_URL ?? "http://localhost:8080"
  ).replace(/\/$/, "");
  try {
    const res = await fetch(`${backendUrl}/api/auth/me`, {
      method: "GET",
      headers: { cookie: cookieHeader },
      cache: "no-store",
    });
    return res.ok;
  } catch {
    return false;
  }
}
