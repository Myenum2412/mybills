export interface EquipmentItem {
  id: string;
  serialNumber: string;
  description: string;
  brand: string;
  unit: string;
  quantity: string;
  supplyRate: string;
  installationRate: string;
}

export interface LowSideWorkItem {
  id: string;
  description: string;
  unit: string;
  quantity: string;
  supplyRate: string;
  installationRate: string;
}

export interface PaymentTermItem {
  id: string;
  label: string;
  description: string;
  percentage: string;
}

export interface QuotationData {
  id: string;
  updatedAt: string;
  // 1. Quotation Information
  quotationNumber: string;
  quotationDate: string;
  customerName: string;
  projectName: string;
  customerGstNumber: string;
  projectLocation: string;
  unitType: string;
  totalTrCapacity: string;
  // 2. Equipment Details
  equipmentItems: EquipmentItem[];
  // 3. Low-Side Works
  pipingAndInsulation: string;
  copperPipingDescription: string;
  electricalCommunicationCabling: string;
  drainPiping: string;
  installationTestingCommissioning: string;
  lowSideItems: LowSideWorkItem[];
  // 4. Financial Summary input
  gstPercentage: string;
  // 5. Payment Terms
  paymentTerms: PaymentTermItem[];
  // 6. Warranty Details
  warrantyType: string;
  warrantyDuration: string;
  warrantyStartDate: string;
  warrantyConditions: string;
  // 7. Bank Details
  bankAccountName: string;
  bankName: string;
  bankAccountNumber: string;
  bankBranch: string;
  bankIfscCode: string;
  // 8. Customer Scope & Responsibilities
  civilWorks: string;
  scaffolding: string;
  electricalPower: string;
  siteClearance: string;
  equipmentLifting: string;
  earthingRequirements: string;
  singlePhaseRequirements: string;
  threePhaseRequirements: string;
  electricalProtectionRequirements: string;
  // 9. Technical Disclaimer & Notes
  technicalDisclaimer: string;
  additionalConditions: string;
  customerNotes: string;
}

export interface LineCalculation {
  supplyAmount: number;
  installationAmount: number;
  totalAmount: number;
}

export interface QuotationTotals {
  equipmentLines: Record<string, LineCalculation>;
  lowSideLines: Record<string, LineCalculation>;
  equipmentSupplySubtotal: number;
  equipmentInstallationSubtotal: number;
  equipmentTotal: number;
  lowSideSupplySubtotal: number;
  lowSideInstallationSubtotal: number;
  lowSideTotal: number;
  supplySubtotal: number;
  installationSubtotal: number;
  baseSubtotal: number;
  gstPercentage: number;
  gstAmount: number;
  subtotalWithGst: number;
  grandTotal: number;
  paymentAmounts: Record<string, number>;
  paymentTotalPercentage: number;
  paymentTotalAmount: number;
}

export const UNIT_TYPE_OPTIONS = [
  "Split AC",
  "Cassette AC",
  "Ductable AC",
  "VRF / VRV",
  "Chiller System",
  "Package Unit",
  "AHU / FCU",
  "Ventilation",
  "Other",
] as const;

export const UNIT_OPTIONS = [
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

export const WARRANTY_TYPE_OPTIONS = [
  "Standard Manufacturer Warranty",
  "Compressor Warranty",
  "Equipment & Parts Warranty",
  "Installation & Workmanship Warranty",
  "Comprehensive Warranty",
  "Extended Warranty",
] as const;

export function createId(prefix: string): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function createBlankEquipmentItem(): EquipmentItem {
  return {
    id: createId("eq"),
    serialNumber: "",
    description: "",
    brand: "",
    unit: "",
    quantity: "",
    supplyRate: "",
    installationRate: "",
  };
}

export function createBlankLowSideItem(): LowSideWorkItem {
  return {
    id: createId("ls"),
    description: "",
    unit: "",
    quantity: "",
    supplyRate: "",
    installationRate: "",
  };
}

export function createBlankPaymentTerm(label = ""): PaymentTermItem {
  return {
    id: createId("pt"),
    label,
    description: "",
    percentage: "",
  };
}

export function createBlankQuotation(): QuotationData {
  return {
    id: createId("qt"),
    updatedAt: "",
    quotationNumber: "",
    quotationDate: "",
    customerName: "",
    projectName: "",
    customerGstNumber: "",
    projectLocation: "",
    unitType: "",
    totalTrCapacity: "",
    equipmentItems: [createBlankEquipmentItem()],
    pipingAndInsulation: "",
    copperPipingDescription: "",
    electricalCommunicationCabling: "",
    drainPiping: "",
    installationTestingCommissioning: "",
    lowSideItems: [createBlankLowSideItem()],
    gstPercentage: "",
    paymentTerms: [
      createBlankPaymentTerm("Advance Payment"),
      createBlankPaymentTerm("Delivery Payment"),
      createBlankPaymentTerm("Commissioning Payment"),
    ],
    warrantyType: "",
    warrantyDuration: "",
    warrantyStartDate: "",
    warrantyConditions: "",
    bankAccountName: "",
    bankName: "",
    bankAccountNumber: "",
    bankBranch: "",
    bankIfscCode: "",
    civilWorks: "",
    scaffolding: "",
    electricalPower: "",
    siteClearance: "",
    equipmentLifting: "",
    earthingRequirements: "",
    singlePhaseRequirements: "",
    threePhaseRequirements: "",
    electricalProtectionRequirements: "",
    technicalDisclaimer: "",
    additionalConditions: "",
    customerNotes: "",
  };
}

export function toNonNegativeNumber(value: string): number {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < 0) return 0;
  return parsed;
}

export function calculateQuotationTotals(data: QuotationData): QuotationTotals {
  const equipmentLines: Record<string, LineCalculation> = {};
  let equipmentSupplySubtotal = 0;
  let equipmentInstallationSubtotal = 0;

  for (const item of data.equipmentItems) {
    const qty = toNonNegativeNumber(item.quantity);
    const supplyRate = toNonNegativeNumber(item.supplyRate);
    const installRate = toNonNegativeNumber(item.installationRate);
    const supplyAmount = qty * supplyRate;
    const installationAmount = qty * installRate;
    const totalAmount = supplyAmount + installationAmount;
    equipmentLines[item.id] = { supplyAmount, installationAmount, totalAmount };
    equipmentSupplySubtotal += supplyAmount;
    equipmentInstallationSubtotal += installationAmount;
  }

  const lowSideLines: Record<string, LineCalculation> = {};
  let lowSideSupplySubtotal = 0;
  let lowSideInstallationSubtotal = 0;

  for (const item of data.lowSideItems) {
    const qty = toNonNegativeNumber(item.quantity);
    const supplyRate = toNonNegativeNumber(item.supplyRate);
    const installRate = toNonNegativeNumber(item.installationRate);
    const supplyAmount = qty * supplyRate;
    const installationAmount = qty * installRate;
    const totalAmount = supplyAmount + installationAmount;
    lowSideLines[item.id] = { supplyAmount, installationAmount, totalAmount };
    lowSideSupplySubtotal += supplyAmount;
    lowSideInstallationSubtotal += installationAmount;
  }

  const equipmentTotal = equipmentSupplySubtotal + equipmentInstallationSubtotal;
  const lowSideTotal = lowSideSupplySubtotal + lowSideInstallationSubtotal;
  const supplySubtotal = equipmentSupplySubtotal + lowSideSupplySubtotal;
  const installationSubtotal =
    equipmentInstallationSubtotal + lowSideInstallationSubtotal;
  const baseSubtotal = supplySubtotal + installationSubtotal;
  const gstPercentage = toNonNegativeNumber(data.gstPercentage);
  const gstAmount = (baseSubtotal * gstPercentage) / 100;
  const subtotalWithGst = baseSubtotal + gstAmount;
  const grandTotal = subtotalWithGst;

  const paymentAmounts: Record<string, number> = {};
  let paymentTotalPercentage = 0;
  let paymentTotalAmount = 0;
  for (const term of data.paymentTerms) {
    const pct = toNonNegativeNumber(term.percentage);
    const amount = (grandTotal * pct) / 100;
    paymentAmounts[term.id] = amount;
    paymentTotalPercentage += pct;
    paymentTotalAmount += amount;
  }

  return {
    equipmentLines,
    lowSideLines,
    equipmentSupplySubtotal,
    equipmentInstallationSubtotal,
    equipmentTotal,
    lowSideSupplySubtotal,
    lowSideInstallationSubtotal,
    lowSideTotal,
    supplySubtotal,
    installationSubtotal,
    baseSubtotal,
    gstPercentage,
    gstAmount,
    subtotalWithGst,
    grandTotal,
    paymentAmounts,
    paymentTotalPercentage,
    paymentTotalAmount,
  };
}

export function validateQuotation(
  data: QuotationData,
): Record<string, string> {
  const errors: Record<string, string> = {};

  if (!data.quotationNumber.trim()) {
    errors.quotationNumber = "Quotation number is required";
  }
  if (!data.quotationDate.trim()) {
    errors.quotationDate = "Quotation date is required";
  }
  if (!data.customerName.trim()) {
    errors.customerName = "Customer name is required";
  }
  if (!data.projectName.trim()) {
    errors.projectName = "Project name is required";
  }

  if (data.totalTrCapacity.trim()) {
    const tr = Number(data.totalTrCapacity);
    if (!Number.isFinite(tr) || tr < 0) {
      errors.totalTrCapacity = "Must be a non-negative number";
    }
  }

  if (data.gstPercentage.trim()) {
    const gst = Number(data.gstPercentage);
    if (!Number.isFinite(gst) || gst < 0 || gst > 100) {
      errors.gstPercentage = "GST percentage must be between 0 and 100";
    }
  }

  for (const item of data.equipmentItems) {
    for (const field of ["quantity", "supplyRate", "installationRate"] as const) {
      const raw = item[field];
      if (raw.trim()) {
        const n = Number(raw);
        if (!Number.isFinite(n) || n < 0) {
          errors[`eq-${item.id}-${field}`] = "Invalid number";
        }
      }
    }
  }

  for (const item of data.lowSideItems) {
    for (const field of ["quantity", "supplyRate", "installationRate"] as const) {
      const raw = item[field];
      if (raw.trim()) {
        const n = Number(raw);
        if (!Number.isFinite(n) || n < 0) {
          errors[`ls-${item.id}-${field}`] = "Invalid number";
        }
      }
    }
  }

  let totalPct = 0;
  for (const term of data.paymentTerms) {
    if (term.percentage.trim()) {
      const pct = Number(term.percentage);
      if (!Number.isFinite(pct) || pct < 0 || pct > 100) {
        errors[`pt-${term.id}-percentage`] = "Must be 0–100";
      } else {
        totalPct += pct;
      }
    }
  }
  if (totalPct > 100.01) {
    errors.paymentTermsTotal = "Total payment percentage cannot exceed 100%";
  }

  return errors;
}

function storageKey(orgId: number): string {
  return `mybills.hvac_quotations.${orgId}`;
}

export function loadQuotations(orgId: number): QuotationData[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(storageKey(orgId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as QuotationData[]) : [];
  } catch {
    return [];
  }
}

export function saveQuotations(orgId: number, list: QuotationData[]): void {
  window.localStorage.setItem(storageKey(orgId), JSON.stringify(list));
}
