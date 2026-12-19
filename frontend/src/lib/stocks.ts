export interface StockItemData {
  id: string;
  updatedAt: string;
  itemName: string;
  sku: string;
  category: string;
  brand: string;
  unit: string;
  quantity: string;
  reorderLevel: string;
  purchaseRate: string;
  sellingRate: string;
  gstPercentage: string;
  location: string;
  notes: string;
  imageDataUrl?: string;
}

export type StockStatus = "In stock" | "Low stock" | "Out of stock";

export const STOCK_UNITS = [
  "Nos",
  "Set",
  "Lot",
  "RM",
  "Sq.ft",
  "Sq.m",
  "TR",
  "KG",
  "Box",
  "LS",
] as const;

export function createBlankStockItem(): StockItemData {
  const id =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? `stk-${crypto.randomUUID()}`
      : `stk-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  return {
    id,
    updatedAt: "",
    itemName: "",
    sku: "",
    category: "",
    brand: "",
    unit: "",
    quantity: "",
    reorderLevel: "",
    purchaseRate: "",
    sellingRate: "",
    gstPercentage: "",
    location: "",
    notes: "",
    imageDataUrl: "",
  };
}

export function getStockStatus(item: StockItemData): StockStatus {
  const qty = Number(item.quantity);
  const reorder = Number(item.reorderLevel);
  if (!Number.isFinite(qty) || qty <= 0) return "Out of stock";
  if (Number.isFinite(reorder) && reorder > 0 && qty <= reorder) {
    return "Low stock";
  }
  return "In stock";
}

export function getStockValue(item: StockItemData): number {
  const qty = Number(item.quantity);
  const rate = Number(item.purchaseRate);
  if (!Number.isFinite(qty) || qty < 0) return 0;
  if (!Number.isFinite(rate) || rate < 0) return 0;
  return qty * rate;
}

export function validateStockItem(data: StockItemData): Record<string, string> {
  const errors: Record<string, string> = {};
  if (!data.itemName.trim()) {
    errors.itemName = "Item name is required";
  }
  if (!data.quantity.trim()) {
    errors.quantity = "Quantity is required";
  } else {
    const qty = Number(data.quantity);
    if (!Number.isFinite(qty) || qty < 0) {
      errors.quantity = "Must be a non-negative number";
    }
  }
  for (const field of ["reorderLevel", "purchaseRate", "sellingRate"] as const) {
    if (data[field].trim()) {
      const n = Number(data[field]);
      if (!Number.isFinite(n) || n < 0) {
        errors[field] = "Must be a non-negative number";
      }
    }
  }
  if (data.gstPercentage.trim()) {
    const gst = Number(data.gstPercentage);
    if (!Number.isFinite(gst) || gst < 0 || gst > 100) {
      errors.gstPercentage = "GST must be between 0 and 100";
    }
  }
  return errors;
}

function storageKey(orgId: number): string {
  return `mybills.stocks.${orgId}`;
}

export function loadStockItems(orgId: number): StockItemData[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(storageKey(orgId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as StockItemData[]) : [];
  } catch {
    return [];
  }
}

export function saveStockItems(orgId: number, list: StockItemData[]): void {
  window.localStorage.setItem(storageKey(orgId), JSON.stringify(list));
}
