export type PettyCashType = "Cash In" | "Cash Out";

export interface PettyCashEntry {
  id: string;
  updatedAt: string;
  voucherNumber: string;
  date: string;
  type: PettyCashType;
  category: string;
  party: string;
  description: string;
  amount: string;
  paymentMode: string;
  reference: string;
  notes: string;
}

export const PETTY_CASH_MODES = [
  "Cash",
  "UPI",
  "Bank Transfer",
  "Cheque",
  "Card",
] as const;

export function createBlankPettyCashEntry(): PettyCashEntry {
  const id =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? `pc-${crypto.randomUUID()}`
      : `pc-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  return {
    id,
    updatedAt: "",
    voucherNumber: "",
    date: "",
    type: "Cash Out",
    category: "",
    party: "",
    description: "",
    amount: "",
    paymentMode: "",
    reference: "",
    notes: "",
  };
}

export function getPettyCashAmount(entry: PettyCashEntry): number {
  const n = Number(entry.amount);
  if (!Number.isFinite(n) || n < 0) return 0;
  return n;
}

export function validatePettyCashEntry(
  data: PettyCashEntry,
): Record<string, string> {
  const errors: Record<string, string> = {};
  if (!data.voucherNumber.trim()) {
    errors.voucherNumber = "Voucher number is required";
  }
  if (!data.date.trim()) {
    errors.date = "Date is required";
  }
  if (!data.description.trim()) {
    errors.description = "Description is required";
  }
  if (!data.amount.trim()) {
    errors.amount = "Amount is required";
  } else {
    const num = Number(data.amount);
    if (!Number.isFinite(num) || num <= 0) {
      errors.amount = "Amount must be greater than 0";
    }
  }
  return errors;
}

function storageKey(orgId: number): string {
  return `mybills.petty_cash.${orgId}`;
}

export function loadPettyCashEntries(orgId: number): PettyCashEntry[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(storageKey(orgId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as PettyCashEntry[]) : [];
  } catch {
    return [];
  }
}

export function savePettyCashEntries(
  orgId: number,
  list: PettyCashEntry[],
): void {
  window.localStorage.setItem(storageKey(orgId), JSON.stringify(list));
}
