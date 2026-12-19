export type CustomerStatus = "Active" | "Inactive";

export interface CustomerData {
  id: string;
  updatedAt: string;
  customerName: string;
  contactPerson: string;
  email: string;
  phone: string;
  gstNumber: string;
  billingAddress: string;
  city: string;
  state: string;
  postalCode: string;
  country: string;
  status: CustomerStatus;
  creditLimit: string;
  notes: string;
  avatarDataUrl?: string;
}

export function createBlankCustomer(): CustomerData {
  const id =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? `cust-${crypto.randomUUID()}`
      : `cust-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  return {
    id,
    updatedAt: "",
    customerName: "",
    contactPerson: "",
    email: "",
    phone: "",
    gstNumber: "",
    billingAddress: "",
    city: "",
    state: "",
    postalCode: "",
    country: "",
    status: "Active",
    creditLimit: "",
    notes: "",
    avatarDataUrl: "",
  };
}

export function validateCustomer(data: CustomerData): Record<string, string> {
  const errors: Record<string, string> = {};
  if (!data.customerName.trim()) {
    errors.customerName = "Customer name is required";
  }
  if (
    data.email.trim() &&
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email.trim())
  ) {
    errors.email = "Enter a valid email address";
  }
  if (data.creditLimit.trim()) {
    const num = Number(data.creditLimit);
    if (!Number.isFinite(num) || num < 0) {
      errors.creditLimit = "Must be a non-negative number";
    }
  }
  return errors;
}

function storageKey(orgId: number): string {
  return `mybills.customers.${orgId}`;
}

export function loadCustomers(orgId: number): CustomerData[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(storageKey(orgId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as CustomerData[]) : [];
  } catch {
    return [];
  }
}

export function saveCustomers(orgId: number, list: CustomerData[]): void {
  window.localStorage.setItem(storageKey(orgId), JSON.stringify(list));
}
