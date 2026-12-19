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

export type OpeningBalanceMap = Record<string, number>;

function openingBalanceKey(orgId: number): string {
  return `mybills.petty_cash_opening.${orgId}`;
}

export function loadOpeningBalances(orgId: number): OpeningBalanceMap {
  if (typeof window === "undefined" || !orgId) return {};
  try {
    const raw = window.localStorage.getItem(openingBalanceKey(orgId));
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const result: OpeningBalanceMap = {};
    for (const [month, val] of Object.entries(parsed)) {
      if (typeof val === "number" && Number.isFinite(val)) {
        result[month] = val;
      }
    }
    return result;
  } catch {
    return {};
  }
}

export function saveOpeningBalance(
  orgId: number,
  month: string,
  amount: number,
): OpeningBalanceMap {
  const current = loadOpeningBalances(orgId);
  const next: OpeningBalanceMap = {
    ...current,
    [month]: Number(amount.toFixed(2)),
  };
  if (typeof window !== "undefined" && orgId) {
    window.localStorage.setItem(openingBalanceKey(orgId), JSON.stringify(next));
  }
  return next;
}

export interface MonthCashSummary {
  month: string;
  openingBalance: number;
  openingSource: "manual" | "carried" | "none";
  cashIn: number;
  cashOut: number;
  closingBalance: number;
  entries: PettyCashEntry[];
}

export function computeMonthCashSummary(
  allEntries: PettyCashEntry[],
  openingBalances: OpeningBalanceMap,
  targetMonth: string,
): MonthCashSummary {
  const monthsSet = new Set<string>([
    ...Object.keys(openingBalances),
    ...allEntries
      .map((e) => e.date.slice(0, 7))
      .filter((m) => /^\d{4}-\d{2}$/.test(m)),
  ]);
  const priorMonths = [...monthsSet]
    .filter((m) => m < targetMonth)
    .sort((a, b) => a.localeCompare(b));

  let runningClosing = 0;
  let hasPriorData = false;

  for (const m of priorMonths) {
    const explicit = Object.prototype.hasOwnProperty.call(openingBalances, m);
    const start = explicit ? openingBalances[m] : runningClosing;
    const monthRows = allEntries.filter((e) => e.date.slice(0, 7) === m);
    const mIn = monthRows
      .filter((e) => e.type === "Cash In")
      .reduce((s, e) => s + getPettyCashAmount(e), 0);
    const mOut = monthRows
      .filter((e) => e.type === "Cash Out")
      .reduce((s, e) => s + getPettyCashAmount(e), 0);
    runningClosing = start + mIn - mOut;
    hasPriorData = true;
  }

  const hasExplicit = Object.prototype.hasOwnProperty.call(
    openingBalances,
    targetMonth,
  );
  const openingBalance = hasExplicit
    ? openingBalances[targetMonth]
    : hasPriorData
      ? runningClosing
      : 0;
  const openingSource: MonthCashSummary["openingSource"] = hasExplicit
    ? "manual"
    : hasPriorData
      ? "carried"
      : "none";

  const entries = allEntries.filter((e) => e.date.slice(0, 7) === targetMonth);
  const cashIn = entries
    .filter((e) => e.type === "Cash In")
    .reduce((s, e) => s + getPettyCashAmount(e), 0);
  const cashOut = entries
    .filter((e) => e.type === "Cash Out")
    .reduce((s, e) => s + getPettyCashAmount(e), 0);
  const closingBalance = openingBalance + cashIn - cashOut;

  return {
    month: targetMonth,
    openingBalance,
    openingSource,
    cashIn,
    cashOut,
    closingBalance,
    entries,
  };
}
