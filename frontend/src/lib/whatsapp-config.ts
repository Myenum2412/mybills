import { formatDate, formatMoney, statusLabel } from "@/lib/format";
import type { Bill } from "@/lib/types";

export interface WhatsAppInvoiceSettings {
  autoSendOnCreate: boolean;
  defaultPhone: string;
}

const DEFAULT_SETTINGS: WhatsAppInvoiceSettings = {
  autoSendOnCreate: true,
  defaultPhone: "",
};

function settingsStorageKey(orgId: number): string {
  return `mybills.whatsapp.settings.${orgId}`;
}

export function loadWhatsAppSettings(orgId: number): WhatsAppInvoiceSettings {
  if (typeof window === "undefined" || !orgId) {
    return { ...DEFAULT_SETTINGS };
  }
  try {
    const raw = window.localStorage.getItem(settingsStorageKey(orgId));
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<WhatsAppInvoiceSettings>;
    return {
      autoSendOnCreate:
        typeof parsed.autoSendOnCreate === "boolean"
          ? parsed.autoSendOnCreate
          : DEFAULT_SETTINGS.autoSendOnCreate,
      defaultPhone:
        typeof parsed.defaultPhone === "string" ? parsed.defaultPhone : "",
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveWhatsAppSettings(
  orgId: number,
  settings: WhatsAppInvoiceSettings,
): void {
  if (typeof window === "undefined" || !orgId) return;
  window.localStorage.setItem(
    settingsStorageKey(orgId),
    JSON.stringify(settings),
  );
}

/**
 * Normalize a phone number into digits suitable for WhatsApp Web (`<cc><number>`).
 * - Strips spaces, dashes, parentheses, and leading `+` or `00`.
 * - If exactly 10 digits are entered (no country code), assumes India (`91`).
 * - Returns `null` if the resulting number is outside the valid 10–15 digit range.
 */
export function normalizeWhatsAppPhone(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  let digits = trimmed.replace(/\D/g, "");
  if (digits.startsWith("00") && digits.length > 2) {
    digits = digits.slice(2);
  }
  if (digits.length === 10) {
    digits = `91${digits}`;
  }
  if (digits.length < 11 || digits.length > 15) {
    return null;
  }
  return digits;
}

export function formatInvoiceWhatsAppMessage(
  bill: Bill,
  orgName?: string,
): string {
  const lines = [
    orgName ? `*Invoice from ${orgName}*` : "*New Invoice*",
    "",
    `*Title:* ${bill.title}`,
  ];
  if (bill.vendor) {
    lines.push(`*Party:* ${bill.vendor}`);
  }
  lines.push(`*Amount:* ${formatMoney(bill.amount)}`);
  lines.push(`*Category:* ${bill.category}`);
  lines.push(`*Due Date:* ${formatDate(bill.dueDate)}`);
  lines.push(`*Status:* ${statusLabel(bill.status)}`);
  if (bill.notes) {
    lines.push(`*Notes:* ${bill.notes}`);
  }
  return lines.join("\n");
}
