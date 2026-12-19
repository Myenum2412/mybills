import { PETTY_CASH_MODES } from "@/lib/petty-cash";
import {
  UNIT_OPTIONS,
  UNIT_TYPE_OPTIONS,
  WARRANTY_TYPE_OPTIONS,
} from "@/lib/quotation";
import { STOCK_UNITS } from "@/lib/stocks";
import { CATEGORIES } from "@/lib/types";

export const DEFAULT_BUSINESS_CATEGORIES = [
  "Retail Store",
  "Wholesale Supplier",
  "Professional Services",
  "Consulting",
  "Technology & Software",
  "Restaurant & Cafe",
  "Healthcare & Clinic",
  "Construction & Contracting",
  "Real Estate",
  "Manufacturing",
  "Education & Training",
  "Logistics & Transport",
  "Hospitality",
  "Other",
] as const;

export type DropdownKey =
  | "invoiceCategories"
  | "stockUnits"
  | "pettyCashModes"
  | "quotationUnitTypes"
  | "quotationUnits"
  | "warrantyTypes"
  | "businessCategories";

export type DropdownOptionsMap = Record<DropdownKey, string[]>;

export const DROPDOWN_META: {
  key: DropdownKey;
  label: string;
  usedIn: string;
  defaults: readonly string[];
}[] = [
  {
    key: "invoiceCategories",
    label: "Invoice Categories",
    usedIn: "Add / Edit Invoice modal",
    defaults: CATEGORIES,
  },
  {
    key: "stockUnits",
    label: "Stock Units",
    usedIn: "New / Edit Stock Item form",
    defaults: STOCK_UNITS,
  },
  {
    key: "pettyCashModes",
    label: "Payment Modes",
    usedIn: "Petty Cash entry form",
    defaults: PETTY_CASH_MODES,
  },
  {
    key: "quotationUnitTypes",
    label: "Quotation Unit Types",
    usedIn: "Quotation Information section",
    defaults: UNIT_TYPE_OPTIONS,
  },
  {
    key: "quotationUnits",
    label: "Quotation Units",
    usedIn: "Equipment & Low-Side Works tables",
    defaults: UNIT_OPTIONS,
  },
  {
    key: "warrantyTypes",
    label: "Warranty Types",
    usedIn: "Quotation Warranty Details section",
    defaults: WARRANTY_TYPE_OPTIONS,
  },
  {
    key: "businessCategories",
    label: "Business Categories",
    usedIn: "Profile Business Details form",
    defaults: DEFAULT_BUSINESS_CATEGORIES,
  },
];

function storageKey(orgId: number): string {
  return `mybills.dropdown_options.${orgId}`;
}

export function defaultDropdownOptions(): DropdownOptionsMap {
  return {
    invoiceCategories: [...CATEGORIES],
    stockUnits: [...STOCK_UNITS],
    pettyCashModes: [...PETTY_CASH_MODES],
    quotationUnitTypes: [...UNIT_TYPE_OPTIONS],
    quotationUnits: [...UNIT_OPTIONS],
    warrantyTypes: [...WARRANTY_TYPE_OPTIONS],
    businessCategories: [...DEFAULT_BUSINESS_CATEGORIES],
  };
}

export function loadDropdownOptions(orgId: number): DropdownOptionsMap {
  const defaults = defaultDropdownOptions();
  if (typeof window === "undefined" || !orgId) return defaults;
  try {
    const raw = window.localStorage.getItem(storageKey(orgId));
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<Record<DropdownKey, unknown>>;
    const result = { ...defaults };
    for (const meta of DROPDOWN_META) {
      const value = parsed[meta.key];
      if (Array.isArray(value)) {
        result[meta.key] = value
          .filter((item): item is string => typeof item === "string")
          .map((item) => item.trim())
          .filter(Boolean);
      }
    }
    return result;
  } catch {
    return defaults;
  }
}

export function getDropdownOptions(orgId: number, key: DropdownKey): string[] {
  return loadDropdownOptions(orgId)[key];
}

export function saveDropdownOptions(
  orgId: number,
  options: DropdownOptionsMap,
): void {
  if (typeof window === "undefined" || !orgId) return;
  window.localStorage.setItem(storageKey(orgId), JSON.stringify(options));
}
