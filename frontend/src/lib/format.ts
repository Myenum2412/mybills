import type { Bill } from "./types";

const moneyFormatter = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const moneyWholeFormatter = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

export function formatMoney(value: number): string {
  return moneyFormatter.format(value ?? 0);
}

export function formatMoneyCompact(value: number): string {
  const abs = Math.abs(value);
  if (abs >= 100000) {
    const compact = value / 100000;
    return `₹${compact.toFixed(compact >= 10 ? 1 : 2).replace(/\.0+$/, "")}L`;
  }
  if (abs >= 1000) {
    const compact = value / 1000;
    return `₹${compact.toFixed(compact >= 10 ? 1 : 2).replace(/\.0+$/, "")}k`;
  }
  return moneyWholeFormatter.format(value);
}

/** Parse a YYYY-MM-DD string as a local calendar date (no UTC shift). */
export function parseDateOnly(value: string): Date {
  const [year, month, day] = value.split("-").map(Number);
  return new Date(year, (month ?? 1) - 1, day ?? 1);
}

export function formatDate(value: string): string {
  return parseDateOnly(value).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export function formatDateShort(value: string): string {
  return parseDateOnly(value).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  });
}

export function formatMonthYear(value: string): string {
  const [year, month] = value.split("-").map(Number);
  return new Date(year, (month ?? 1) - 1, 1).toLocaleDateString("en-US", {
    month: "long",
    year: "numeric",
  });
}

export function todayParam(): string {
  return toDateInputValue(new Date());
}

export function toDateInputValue(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/** Current month in local time as YYYY-MM. */
export function currentMonthParam(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
}

/** Shift a YYYY-MM month string by a number of months. */
export function shiftMonth(month: string, delta: number): string {
  const [year, mon] = month.split("-").map(Number);
  const date = new Date(year, (mon ?? 1) - 1 + delta, 1);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

export function relativeDueText(bill: Bill): string {
  if (bill.status === "paid") {
    if (bill.paidAt) {
      return `Paid ${new Date(bill.paidAt).toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
      })}`;
    }
    return "Paid";
  }
  if (bill.daysUntilDue === 0) return "Due today";
  if (bill.daysUntilDue === 1) return "Due tomorrow";
  if (bill.daysUntilDue > 1) return `Due in ${bill.daysUntilDue} days`;
  if (bill.daysUntilDue === -1) return "1 day overdue";
  return `${Math.abs(bill.daysUntilDue)} days overdue`;
}

export function statusLabel(status: Bill["status"]): string {
  switch (status) {
    case "paid":
      return "Paid";
    case "overdue":
      return "Overdue";
    default:
      return "Pending";
  }
}

export function colorForCategory(category: string): string {
  const palette = [
    "#167a55",
    "#2f6fa8",
    "#7c5cbf",
    "#b7791f",
    "#d1653f",
    "#0f8a8a",
    "#c2416b",
    "#4d6b2f",
    "#9a5b2e",
  ];
  let hash = 0;
  for (const char of category) {
    hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  }
  return palette[hash % palette.length];
}

export function roleLabel(role: string): string {
  switch (role) {
    case "owner":
      return "Owner";
    case "general_admin":
      return "General Admin";
    case "admin":
      return "Admin";
    case "manager":
      return "Manager";
    case "staff":
      return "Staff";
    case "member":
      return "Member";
    default:
      return role
        .split(/[_-\s]+/)
        .filter(Boolean)
        .map((part) => part[0].toUpperCase() + part.slice(1))
        .join(" ");
  }
}

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}
