"use client";

import * as React from "react";
import { Eye, Plus, RotateCcw, Save, Trash2 } from "lucide-react";

import { useAuth } from "@/components/AuthProvider";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { getDropdownOptions } from "@/lib/dropdown-options";
import { formatMoney } from "@/lib/format";
import {
  calculateQuotationTotals,
  createBlankEquipmentItem,
  createBlankLowSideItem,
  createBlankPaymentTerm,
  validateQuotation,
  type EquipmentItem,
  type LowSideWorkItem,
  type PaymentTermItem,
  type QuotationData,
} from "@/lib/quotation";

interface QuotationFormProps {
  value: QuotationData;
  isEditingExisting: boolean;
  onChange: (next: QuotationData) => void;
  onSave: (data: QuotationData) => void;
  onPreview: () => void;
  onReset: () => void;
}

const inputClass =
  "h-9 w-full rounded-md border border-input bg-background px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/40";
const textareaClass =
  "w-full resize-y rounded-md border border-input bg-background px-3 py-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/40";
const tableInputClass =
  "h-8 w-full min-w-[84px] rounded border border-input bg-background px-2 text-xs outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/40";
const readOnlyCellClass =
  "whitespace-nowrap px-2.5 py-2 text-right text-xs font-medium tabular-nums text-foreground";

function SectionHeader({
  number,
  title,
  description,
  action,
}: {
  number: string;
  title: string;
  description?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-3.5">
      <div>
        <h2 className="text-sm font-semibold tracking-tight text-foreground">
          {number}. {title}
        </h2>
        {description && (
          <p className="mt-0.5 text-xs text-muted-foreground">{description}</p>
        )}
      </div>
      {action}
    </div>
  );
}

export function QuotationForm({
  value,
  isEditingExisting,
  onChange,
  onSave,
  onPreview,
  onReset,
}: QuotationFormProps) {
  const { auth } = useAuth();
  const orgId = auth?.activeOrgId ?? auth?.organizations[0]?.id ?? 0;
  const unitTypeOptions = React.useMemo(
    () => getDropdownOptions(orgId, "quotationUnitTypes"),
    [orgId],
  );
  const unitOptions = React.useMemo(
    () => getDropdownOptions(orgId, "quotationUnits"),
    [orgId],
  );
  const warrantyTypeOptions = React.useMemo(
    () => getDropdownOptions(orgId, "warrantyTypes"),
    [orgId],
  );
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const totals = React.useMemo(() => calculateQuotationTotals(value), [value]);

  function setField<K extends keyof QuotationData>(
    key: K,
    nextVal: QuotationData[K],
  ) {
    onChange({ ...value, [key]: nextVal });
    if (errors[key as string]) {
      setErrors((prev) => {
        const copy = { ...prev };
        delete copy[key as string];
        return copy;
      });
    }
  }

  function updateEquipment(id: string, patch: Partial<EquipmentItem>) {
    onChange({
      ...value,
      equipmentItems: value.equipmentItems.map((row) =>
        row.id === id ? { ...row, ...patch } : row,
      ),
    });
  }

  function removeEquipment(id: string) {
    const remaining = value.equipmentItems.filter((row) => row.id !== id);
    onChange({
      ...value,
      equipmentItems:
        remaining.length > 0 ? remaining : [createBlankEquipmentItem()],
    });
  }

  function updateLowSide(id: string, patch: Partial<LowSideWorkItem>) {
    onChange({
      ...value,
      lowSideItems: value.lowSideItems.map((row) =>
        row.id === id ? { ...row, ...patch } : row,
      ),
    });
  }

  function removeLowSide(id: string) {
    const remaining = value.lowSideItems.filter((row) => row.id !== id);
    onChange({
      ...value,
      lowSideItems:
        remaining.length > 0 ? remaining : [createBlankLowSideItem()],
    });
  }

  function updatePaymentTerm(id: string, patch: Partial<PaymentTermItem>) {
    onChange({
      ...value,
      paymentTerms: value.paymentTerms.map((row) =>
        row.id === id ? { ...row, ...patch } : row,
      ),
    });
    if (errors.paymentTermsTotal) {
      setErrors((prev) => {
        const copy = { ...prev };
        delete copy.paymentTermsTotal;
        return copy;
      });
    }
  }

  function removePaymentTerm(id: string) {
    const remaining = value.paymentTerms.filter((row) => row.id !== id);
    onChange({
      ...value,
      paymentTerms:
        remaining.length > 0 ? remaining : [createBlankPaymentTerm()],
    });
  }

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const validationErrors = validateQuotation(value);
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      const firstError = document.querySelector("[aria-invalid='true']");
      if (firstError instanceof HTMLElement) {
        firstError.scrollIntoView({ behavior: "smooth", block: "center" });
        firstError.focus();
      }
      return;
    }
    setErrors({});
    onSave(value);
  }

  return (
    <form onSubmit={handleSubmit} className="w-full min-w-0 space-y-5" noValidate>
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-card px-5 py-3">
        <div className="text-sm text-muted-foreground">
          {isEditingExisting ? "Editing saved quotation" : "New blank quotation"}
          {Object.keys(errors).length > 0 && (
            <span className="ml-3 font-medium text-destructive">
              Please fix {Object.keys(errors).length} validation{" "}
              {Object.keys(errors).length === 1 ? "issue" : "issues"}
            </span>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              setErrors({});
              onReset();
            }}
          >
            <RotateCcw className="size-3.5" aria-hidden="true" />
            Clear form
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={onPreview}>
            <Eye className="size-3.5" aria-hidden="true" />
            Preview &amp; Print
          </Button>
          <Button type="submit" size="sm">
            <Save className="size-3.5" aria-hidden="true" />
            {isEditingExisting ? "Update quotation" : "Save quotation"}
          </Button>
        </div>
      </div>

      {/* 1. Quotation Information */}
      <section className="min-w-0 overflow-hidden rounded-lg border border-border bg-card">
        <SectionHeader
          number="1"
          title="Quotation Information"
          description="Core reference, customer, and project capacity fields"
        />
        <div className="grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-4">
          <div className="grid gap-1.5">
            <Label htmlFor="qt-number">
              Quotation Number <span className="text-destructive">*</span>
            </Label>
            <Input
              id="qt-number"
              value={value.quotationNumber}
              onChange={(e) => setField("quotationNumber", e.target.value)}
              aria-invalid={Boolean(errors.quotationNumber)}
              className="h-9 bg-background"
            />
            {errors.quotationNumber && (
              <p className="text-xs text-destructive">{errors.quotationNumber}</p>
            )}
          </div>

          <div className="grid gap-1.5">
            <Label htmlFor="qt-date">
              Quotation Date <span className="text-destructive">*</span>
            </Label>
            <Input
              id="qt-date"
              type="date"
              value={value.quotationDate}
              onChange={(e) => setField("quotationDate", e.target.value)}
              aria-invalid={Boolean(errors.quotationDate)}
              className="h-9 bg-background"
            />
            {errors.quotationDate && (
              <p className="text-xs text-destructive">{errors.quotationDate}</p>
            )}
          </div>

          <div className="grid gap-1.5">
            <Label htmlFor="qt-customer">
              Customer Name <span className="text-destructive">*</span>
            </Label>
            <Input
              id="qt-customer"
              value={value.customerName}
              onChange={(e) => setField("customerName", e.target.value)}
              aria-invalid={Boolean(errors.customerName)}
              className="h-9 bg-background"
            />
            {errors.customerName && (
              <p className="text-xs text-destructive">{errors.customerName}</p>
            )}
          </div>

          <div className="grid gap-1.5">
            <Label htmlFor="qt-project">
              Project Name <span className="text-destructive">*</span>
            </Label>
            <Input
              id="qt-project"
              value={value.projectName}
              onChange={(e) => setField("projectName", e.target.value)}
              aria-invalid={Boolean(errors.projectName)}
              className="h-9 bg-background"
            />
            {errors.projectName && (
              <p className="text-xs text-destructive">{errors.projectName}</p>
            )}
          </div>

          <div className="grid gap-1.5">
            <Label htmlFor="qt-gst-num">Customer GST Number</Label>
            <Input
              id="qt-gst-num"
              value={value.customerGstNumber}
              onChange={(e) => setField("customerGstNumber", e.target.value)}
              className="h-9 bg-background"
            />
          </div>

          <div className="grid gap-1.5">
            <Label htmlFor="qt-location">Project Location</Label>
            <Input
              id="qt-location"
              value={value.projectLocation}
              onChange={(e) => setField("projectLocation", e.target.value)}
              className="h-9 bg-background"
            />
          </div>

          <div className="grid gap-1.5">
            <Label htmlFor="qt-unit-type">Unit Type</Label>
            <select
              id="qt-unit-type"
              value={value.unitType}
              onChange={(e) => setField("unitType", e.target.value)}
              className={inputClass}
            >
              <option value="" />
              {unitTypeOptions.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
          </div>

          <div className="grid gap-1.5">
            <Label htmlFor="qt-tr">Total TR Capacity</Label>
            <Input
              id="qt-tr"
              type="number"
              min="0"
              step="any"
              value={value.totalTrCapacity}
              onChange={(e) => setField("totalTrCapacity", e.target.value)}
              aria-invalid={Boolean(errors.totalTrCapacity)}
              className="h-9 bg-background tabular-nums"
            />
            {errors.totalTrCapacity && (
              <p className="text-xs text-destructive">{errors.totalTrCapacity}</p>
            )}
          </div>
        </div>
      </section>

      {/* 2. Equipment Details */}
      <section className="min-w-0 overflow-hidden rounded-lg border border-border bg-card">
        <SectionHeader
          number="2"
          title="Equipment Details"
          description="Supply and installation amounts calculate automatically from Quantity × Rate"
          action={
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() =>
                onChange({
                  ...value,
                  equipmentItems: [
                    ...value.equipmentItems,
                    createBlankEquipmentItem(),
                  ],
                })
              }
            >
              <Plus className="size-3.5" aria-hidden="true" />
              Add equipment row
            </Button>
          }
        />
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-xs">
            <thead>
              <tr className="border-b border-border bg-muted/40 text-left uppercase tracking-[0.04em] text-muted-foreground">
                <th className="px-2.5 py-2.5 font-medium">Serial No.</th>
                <th className="min-w-[200px] px-2.5 py-2.5 font-medium">
                  Equipment Description
                </th>
                <th className="min-w-[120px] px-2.5 py-2.5 font-medium">
                  Brand / Make
                </th>
                <th className="min-w-[84px] px-2.5 py-2.5 font-medium">Unit</th>
                <th className="px-2.5 py-2.5 text-right font-medium">Quantity</th>
                <th className="px-2.5 py-2.5 text-right font-medium">
                  Supply Rate
                </th>
                <th className="px-2.5 py-2.5 text-right font-medium">
                  Supply Amount
                </th>
                <th className="px-2.5 py-2.5 text-right font-medium">
                  Installation Rate
                </th>
                <th className="px-2.5 py-2.5 text-right font-medium">
                  Installation Amount
                </th>
                <th className="px-2.5 py-2.5 text-right font-medium">
                  Total Amount
                </th>
                <th className="w-10 px-2 py-2.5">
                  <span className="sr-only">Remove</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {value.equipmentItems.map((row) => {
                const calc = totals.equipmentLines[row.id];
                return (
                  <tr
                    key={row.id}
                    className="border-b border-border last:border-b-0"
                  >
                    <td className="px-2 py-2">
                      <input
                        aria-label="Serial Number"
                        value={row.serialNumber}
                        onChange={(e) =>
                          updateEquipment(row.id, {
                            serialNumber: e.target.value,
                          })
                        }
                        className={tableInputClass}
                      />
                    </td>
                    <td className="px-2 py-2">
                      <input
                        aria-label="Equipment Description"
                        value={row.description}
                        onChange={(e) =>
                          updateEquipment(row.id, {
                            description: e.target.value,
                          })
                        }
                        className={tableInputClass}
                      />
                    </td>
                    <td className="px-2 py-2">
                      <input
                        aria-label="Brand / Make"
                        value={row.brand}
                        onChange={(e) =>
                          updateEquipment(row.id, { brand: e.target.value })
                        }
                        className={tableInputClass}
                      />
                    </td>
                    <td className="px-2 py-2">
                      <select
                        aria-label="Equipment Unit"
                        value={row.unit}
                        onChange={(e) =>
                          updateEquipment(row.id, { unit: e.target.value })
                        }
                        className={tableInputClass}
                      >
                        <option value="" />
                        {unitOptions.map((unit) => (
                          <option key={unit} value={unit}>
                            {unit}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="px-2 py-2">
                      <input
                        aria-label="Equipment Quantity"
                        type="number"
                        min="0"
                        step="any"
                        aria-invalid={Boolean(errors[`eq-${row.id}-quantity`])}
                        value={row.quantity}
                        onChange={(e) =>
                          updateEquipment(row.id, { quantity: e.target.value })
                        }
                        className={`${tableInputClass} text-right tabular-nums`}
                      />
                    </td>
                    <td className="px-2 py-2">
                      <input
                        aria-label="Equipment Supply Rate"
                        type="number"
                        min="0"
                        step="any"
                        aria-invalid={Boolean(
                          errors[`eq-${row.id}-supplyRate`],
                        )}
                        value={row.supplyRate}
                        onChange={(e) =>
                          updateEquipment(row.id, {
                            supplyRate: e.target.value,
                          })
                        }
                        className={`${tableInputClass} text-right tabular-nums`}
                      />
                    </td>
                    <td className={readOnlyCellClass}>
                      {formatMoney(calc?.supplyAmount ?? 0)}
                    </td>
                    <td className="px-2 py-2">
                      <input
                        aria-label="Equipment Installation Rate"
                        type="number"
                        min="0"
                        step="any"
                        aria-invalid={Boolean(
                          errors[`eq-${row.id}-installationRate`],
                        )}
                        value={row.installationRate}
                        onChange={(e) =>
                          updateEquipment(row.id, {
                            installationRate: e.target.value,
                          })
                        }
                        className={`${tableInputClass} text-right tabular-nums`}
                      />
                    </td>
                    <td className={readOnlyCellClass}>
                      {formatMoney(calc?.installationAmount ?? 0)}
                    </td>
                    <td className={`${readOnlyCellClass} font-semibold`}>
                      {formatMoney(calc?.totalAmount ?? 0)}
                    </td>
                    <td className="px-2 py-2 text-center">
                      <button
                        type="button"
                        onClick={() => removeEquipment(row.id)}
                        aria-label="Remove equipment row"
                        className="icon-btn size-7 text-muted-foreground hover:text-destructive"
                      >
                        <Trash2 className="size-3.5" aria-hidden="true" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr className="border-t border-border bg-muted/30 text-xs font-semibold">
                <td colSpan={6} className="px-3 py-2.5 text-right text-muted-foreground">
                  Equipment Subtotals
                </td>
                <td className="px-2.5 py-2.5 text-right tabular-nums">
                  {formatMoney(totals.equipmentSupplySubtotal)}
                </td>
                <td />
                <td className="px-2.5 py-2.5 text-right tabular-nums">
                  {formatMoney(totals.equipmentInstallationSubtotal)}
                </td>
                <td className="px-2.5 py-2.5 text-right tabular-nums">
                  {formatMoney(totals.equipmentTotal)}
                </td>
                <td />
              </tr>
            </tfoot>
          </table>
        </div>
      </section>

      {/* 3. Low-Side Works */}
      <section className="min-w-0 overflow-hidden rounded-lg border border-border bg-card">
        <SectionHeader
          number="3"
          title="Low-Side Works"
          description="Technical descriptions and repeatable pricing rows for low-side installation works"
          action={
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() =>
                onChange({
                  ...value,
                  lowSideItems: [...value.lowSideItems, createBlankLowSideItem()],
                })
              }
            >
              <Plus className="size-3.5" aria-hidden="true" />
              Add low-side row
            </Button>
          }
        />
        <div className="grid gap-4 border-b border-border p-5 sm:grid-cols-2 lg:grid-cols-3">
          <div className="grid gap-1.5">
            <Label htmlFor="ls-piping">Piping &amp; Insulation</Label>
            <textarea
              id="ls-piping"
              rows={2}
              value={value.pipingAndInsulation}
              onChange={(e) => setField("pipingAndInsulation", e.target.value)}
              className={textareaClass}
            />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="ls-copper">Copper Piping Description</Label>
            <textarea
              id="ls-copper"
              rows={2}
              value={value.copperPipingDescription}
              onChange={(e) =>
                setField("copperPipingDescription", e.target.value)
              }
              className={textareaClass}
            />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="ls-cabling">Electrical Communication Cabling</Label>
            <textarea
              id="ls-cabling"
              rows={2}
              value={value.electricalCommunicationCabling}
              onChange={(e) =>
                setField("electricalCommunicationCabling", e.target.value)
              }
              className={textareaClass}
            />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="ls-drain">Drain Piping</Label>
            <textarea
              id="ls-drain"
              rows={2}
              value={value.drainPiping}
              onChange={(e) => setField("drainPiping", e.target.value)}
              className={textareaClass}
            />
          </div>
          <div className="grid gap-1.5 sm:col-span-2">
            <Label htmlFor="ls-itc">
              Installation, Testing &amp; Commissioning
            </Label>
            <textarea
              id="ls-itc"
              rows={2}
              value={value.installationTestingCommissioning}
              onChange={(e) =>
                setField("installationTestingCommissioning", e.target.value)
              }
              className={textareaClass}
            />
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-xs">
            <thead>
              <tr className="border-b border-border bg-muted/40 text-left uppercase tracking-[0.04em] text-muted-foreground">
                <th className="min-w-[240px] px-2.5 py-2.5 font-medium">
                  Work Description
                </th>
                <th className="min-w-[84px] px-2.5 py-2.5 font-medium">Unit</th>
                <th className="px-2.5 py-2.5 text-right font-medium">Quantity</th>
                <th className="px-2.5 py-2.5 text-right font-medium">
                  Supply Rate
                </th>
                <th className="px-2.5 py-2.5 text-right font-medium">
                  Supply Amount
                </th>
                <th className="px-2.5 py-2.5 text-right font-medium">
                  Installation Rate
                </th>
                <th className="px-2.5 py-2.5 text-right font-medium">
                  Installation Amount
                </th>
                <th className="px-2.5 py-2.5 text-right font-medium">
                  Total Amount
                </th>
                <th className="w-10 px-2 py-2.5">
                  <span className="sr-only">Remove</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {value.lowSideItems.map((row) => {
                const calc = totals.lowSideLines[row.id];
                return (
                  <tr
                    key={row.id}
                    className="border-b border-border last:border-b-0"
                  >
                    <td className="px-2 py-2">
                      <input
                        aria-label="Low-side Work Description"
                        value={row.description}
                        onChange={(e) =>
                          updateLowSide(row.id, { description: e.target.value })
                        }
                        className={tableInputClass}
                      />
                    </td>
                    <td className="px-2 py-2">
                      <select
                        aria-label="Low-side Unit"
                        value={row.unit}
                        onChange={(e) =>
                          updateLowSide(row.id, { unit: e.target.value })
                        }
                        className={tableInputClass}
                      >
                        <option value="" />
                        {unitOptions.map((unit) => (
                          <option key={unit} value={unit}>
                            {unit}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="px-2 py-2">
                      <input
                        aria-label="Low-side Quantity"
                        type="number"
                        min="0"
                        step="any"
                        aria-invalid={Boolean(errors[`ls-${row.id}-quantity`])}
                        value={row.quantity}
                        onChange={(e) =>
                          updateLowSide(row.id, { quantity: e.target.value })
                        }
                        className={`${tableInputClass} text-right tabular-nums`}
                      />
                    </td>
                    <td className="px-2 py-2">
                      <input
                        aria-label="Low-side Supply Rate"
                        type="number"
                        min="0"
                        step="any"
                        aria-invalid={Boolean(
                          errors[`ls-${row.id}-supplyRate`],
                        )}
                        value={row.supplyRate}
                        onChange={(e) =>
                          updateLowSide(row.id, { supplyRate: e.target.value })
                        }
                        className={`${tableInputClass} text-right tabular-nums`}
                      />
                    </td>
                    <td className={readOnlyCellClass}>
                      {formatMoney(calc?.supplyAmount ?? 0)}
                    </td>
                    <td className="px-2 py-2">
                      <input
                        aria-label="Low-side Installation Rate"
                        type="number"
                        min="0"
                        step="any"
                        aria-invalid={Boolean(
                          errors[`ls-${row.id}-installationRate`],
                        )}
                        value={row.installationRate}
                        onChange={(e) =>
                          updateLowSide(row.id, {
                            installationRate: e.target.value,
                          })
                        }
                        className={`${tableInputClass} text-right tabular-nums`}
                      />
                    </td>
                    <td className={readOnlyCellClass}>
                      {formatMoney(calc?.installationAmount ?? 0)}
                    </td>
                    <td className={`${readOnlyCellClass} font-semibold`}>
                      {formatMoney(calc?.totalAmount ?? 0)}
                    </td>
                    <td className="px-2 py-2 text-center">
                      <button
                        type="button"
                        onClick={() => removeLowSide(row.id)}
                        aria-label="Remove low-side row"
                        className="icon-btn size-7 text-muted-foreground hover:text-destructive"
                      >
                        <Trash2 className="size-3.5" aria-hidden="true" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr className="border-t border-border bg-muted/30 text-xs font-semibold">
                <td colSpan={4} className="px-3 py-2.5 text-right text-muted-foreground">
                  Low-Side Works Subtotals
                </td>
                <td className="px-2.5 py-2.5 text-right tabular-nums">
                  {formatMoney(totals.lowSideSupplySubtotal)}
                </td>
                <td />
                <td className="px-2.5 py-2.5 text-right tabular-nums">
                  {formatMoney(totals.lowSideInstallationSubtotal)}
                </td>
                <td className="px-2.5 py-2.5 text-right tabular-nums">
                  {formatMoney(totals.lowSideTotal)}
                </td>
                <td />
              </tr>
            </tfoot>
          </table>
        </div>
      </section>

      {/* 4. Financial Summary & 5. Payment Terms */}
      <div className="grid gap-5 xl:grid-cols-2">
        <section className="min-w-0 overflow-hidden rounded-lg border border-border bg-card">
          <SectionHeader
            number="4"
            title="Financial Summary"
            description="Calculated totals based on entered quantities, rates, and GST percentage"
          />
          <div className="p-5">
            <div className="mb-4 grid max-w-xs gap-1.5">
              <Label htmlFor="qt-gst-pct">GST Percentage (%)</Label>
              <Input
                id="qt-gst-pct"
                type="number"
                min="0"
                max="100"
                step="any"
                value={value.gstPercentage}
                onChange={(e) => setField("gstPercentage", e.target.value)}
                aria-invalid={Boolean(errors.gstPercentage)}
                className="h-9 bg-background tabular-nums"
              />
              {errors.gstPercentage && (
                <p className="text-xs text-destructive">{errors.gstPercentage}</p>
              )}
            </div>

            <dl className="divide-y divide-border rounded-md border border-border text-sm">
              <div className="flex items-center justify-between px-4 py-2.5">
                <dt className="text-muted-foreground">Supply Subtotal</dt>
                <dd className="font-medium tabular-nums">
                  {formatMoney(totals.supplySubtotal)}
                </dd>
              </div>
              <div className="flex items-center justify-between px-4 py-2.5">
                <dt className="text-muted-foreground">Installation Subtotal</dt>
                <dd className="font-medium tabular-nums">
                  {formatMoney(totals.installationSubtotal)}
                </dd>
              </div>
              <div className="flex items-center justify-between px-4 py-2.5">
                <dt className="text-muted-foreground">Equipment Total</dt>
                <dd className="font-medium tabular-nums">
                  {formatMoney(totals.equipmentTotal)}
                </dd>
              </div>
              <div className="flex items-center justify-between px-4 py-2.5">
                <dt className="text-muted-foreground">Low-Side Works Total</dt>
                <dd className="font-medium tabular-nums">
                  {formatMoney(totals.lowSideTotal)}
                </dd>
              </div>
              <div className="flex items-center justify-between px-4 py-2.5">
                <dt className="text-muted-foreground">
                  GST Amount ({totals.gstPercentage}%)
                </dt>
                <dd className="font-medium tabular-nums">
                  {formatMoney(totals.gstAmount)}
                </dd>
              </div>
              <div className="flex items-center justify-between px-4 py-2.5">
                <dt className="text-muted-foreground">Subtotal with GST</dt>
                <dd className="font-medium tabular-nums">
                  {formatMoney(totals.subtotalWithGst)}
                </dd>
              </div>
              <div className="flex items-center justify-between bg-muted/40 px-4 py-3 text-base font-semibold text-foreground">
                <dt>Grand Total Project Cost</dt>
                <dd className="tabular-nums">
                  {formatMoney(totals.grandTotal)}
                </dd>
              </div>
            </dl>
          </div>
        </section>

        <section className="min-w-0 overflow-hidden rounded-lg border border-border bg-card">
          <SectionHeader
            number="5"
            title="Payment Terms"
            description="Payment amounts calculate automatically from the grand total project cost"
            action={
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() =>
                  onChange({
                    ...value,
                    paymentTerms: [
                      ...value.paymentTerms,
                      createBlankPaymentTerm(),
                    ],
                  })
                }
              >
                <Plus className="size-3.5" aria-hidden="true" />
                Add term
              </Button>
            }
          />
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-xs">
              <thead>
                <tr className="border-b border-border bg-muted/40 text-left uppercase tracking-[0.04em] text-muted-foreground">
                  <th className="min-w-[140px] px-3 py-2.5 font-medium">
                    Milestone
                  </th>
                  <th className="min-w-[180px] px-3 py-2.5 font-medium">
                    Payment Description
                  </th>
                  <th className="w-24 px-3 py-2.5 text-right font-medium">%</th>
                  <th className="w-32 px-3 py-2.5 text-right font-medium">
                    Payment Amount
                  </th>
                  <th className="w-10 px-2 py-2.5">
                    <span className="sr-only">Remove</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {value.paymentTerms.map((term) => (
                  <tr
                    key={term.id}
                    className="border-b border-border last:border-b-0"
                  >
                    <td className="px-2 py-2">
                      <input
                        aria-label="Payment Milestone"
                        value={term.label}
                        onChange={(e) =>
                          updatePaymentTerm(term.id, { label: e.target.value })
                        }
                        className={tableInputClass}
                      />
                    </td>
                    <td className="px-2 py-2">
                      <input
                        aria-label="Payment Description"
                        value={term.description}
                        onChange={(e) =>
                          updatePaymentTerm(term.id, {
                            description: e.target.value,
                          })
                        }
                        className={tableInputClass}
                      />
                    </td>
                    <td className="px-2 py-2">
                      <input
                        aria-label="Payment Percentage"
                        type="number"
                        min="0"
                        max="100"
                        step="any"
                        aria-invalid={Boolean(
                          errors[`pt-${term.id}-percentage`],
                        )}
                        value={term.percentage}
                        onChange={(e) =>
                          updatePaymentTerm(term.id, {
                            percentage: e.target.value,
                          })
                        }
                        className={`${tableInputClass} text-right tabular-nums`}
                      />
                    </td>
                    <td className={`${readOnlyCellClass} font-semibold`}>
                      {formatMoney(totals.paymentAmounts[term.id] ?? 0)}
                    </td>
                    <td className="px-2 py-2 text-center">
                      <button
                        type="button"
                        onClick={() => removePaymentTerm(term.id)}
                        aria-label="Remove payment term"
                        className="icon-btn size-7 text-muted-foreground hover:text-destructive"
                      >
                        <Trash2 className="size-3.5" aria-hidden="true" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t border-border bg-muted/30 text-xs font-semibold">
                  <td
                    colSpan={2}
                    className="px-3 py-2.5 text-right text-muted-foreground"
                  >
                    Payment Total
                  </td>
                  <td className="px-3 py-2.5 text-right tabular-nums">
                    {totals.paymentTotalPercentage.toFixed(2).replace(/\.00$/, "")}%
                  </td>
                  <td className="px-2.5 py-2.5 text-right tabular-nums">
                    {formatMoney(totals.paymentTotalAmount)}
                  </td>
                  <td />
                </tr>
              </tfoot>
            </table>
          </div>
          {errors.paymentTermsTotal && (
            <p className="px-5 py-3 text-xs font-medium text-destructive">
              {errors.paymentTermsTotal}
            </p>
          )}
        </section>
      </div>

      {/* 6. Warranty Details & 7. Bank Details */}
      <div className="grid gap-5 xl:grid-cols-2">
        <section className="min-w-0 overflow-hidden rounded-lg border border-border bg-card">
          <SectionHeader number="6" title="Warranty Details" />
          <div className="grid gap-4 p-5 sm:grid-cols-2">
            <div className="grid gap-1.5 sm:col-span-2">
              <Label htmlFor="wr-type">Warranty Type</Label>
              <select
                id="wr-type"
                value={value.warrantyType}
                onChange={(e) => setField("warrantyType", e.target.value)}
                className={inputClass}
              >
                <option value="" />
                {warrantyTypeOptions.map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="wr-duration">Warranty Duration</Label>
              <Input
                id="wr-duration"
                value={value.warrantyDuration}
                onChange={(e) => setField("warrantyDuration", e.target.value)}
                className="h-9 bg-background"
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="wr-start">Warranty Start Date</Label>
              <Input
                id="wr-start"
                type="date"
                value={value.warrantyStartDate}
                onChange={(e) => setField("warrantyStartDate", e.target.value)}
                className="h-9 bg-background"
              />
            </div>
            <div className="grid gap-1.5 sm:col-span-2">
              <Label htmlFor="wr-conditions">Warranty Conditions</Label>
              <textarea
                id="wr-conditions"
                rows={3}
                value={value.warrantyConditions}
                onChange={(e) => setField("warrantyConditions", e.target.value)}
                className={textareaClass}
              />
            </div>
          </div>
        </section>

        <section className="min-w-0 overflow-hidden rounded-lg border border-border bg-card">
          <SectionHeader number="7" title="Bank Details" />
          <div className="grid gap-4 p-5 sm:grid-cols-2">
            <div className="grid gap-1.5 sm:col-span-2">
              <Label htmlFor="bk-account-name">Account Name</Label>
              <Input
                id="bk-account-name"
                value={value.bankAccountName}
                onChange={(e) => setField("bankAccountName", e.target.value)}
                className="h-9 bg-background"
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="bk-name">Bank Name</Label>
              <Input
                id="bk-name"
                value={value.bankName}
                onChange={(e) => setField("bankName", e.target.value)}
                className="h-9 bg-background"
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="bk-number">Account Number</Label>
              <Input
                id="bk-number"
                value={value.bankAccountNumber}
                onChange={(e) => setField("bankAccountNumber", e.target.value)}
                className="h-9 bg-background"
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="bk-branch">Branch</Label>
              <Input
                id="bk-branch"
                value={value.bankBranch}
                onChange={(e) => setField("bankBranch", e.target.value)}
                className="h-9 bg-background"
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="bk-ifsc">IFSC Code</Label>
              <Input
                id="bk-ifsc"
                value={value.bankIfscCode}
                onChange={(e) => setField("bankIfscCode", e.target.value)}
                className="h-9 bg-background"
              />
            </div>
          </div>
        </section>
      </div>

      {/* 8. Customer Scope & Responsibilities */}
      <section className="min-w-0 overflow-hidden rounded-lg border border-border bg-card">
        <SectionHeader
          number="8"
          title="Customer Scope & Responsibilities"
          description="Specify site readiness, civil, lifting, and electrical obligations"
        />
        <div className="grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-3">
          {(
            [
              ["civilWorks", "Civil Works"],
              ["scaffolding", "Scaffolding"],
              ["electricalPower", "Electrical Power"],
              ["siteClearance", "Site Clearance"],
              ["equipmentLifting", "Equipment Lifting"],
              ["earthingRequirements", "Earthing Requirements"],
              ["singlePhaseRequirements", "Single Phase Requirements"],
              ["threePhaseRequirements", "Three Phase Requirements"],
              [
                "electricalProtectionRequirements",
                "Electrical Protection Requirements",
              ],
            ] as const
          ).map(([field, label]) => (
            <div key={field} className="grid gap-1.5">
              <Label htmlFor={`sc-${field}`}>{label}</Label>
              <textarea
                id={`sc-${field}`}
                rows={2}
                value={value[field]}
                onChange={(e) => setField(field, e.target.value)}
                className={textareaClass}
              />
            </div>
          ))}
        </div>
      </section>

      {/* 9. Technical Disclaimer & Notes */}
      <section className="min-w-0 overflow-hidden rounded-lg border border-border bg-card">
        <SectionHeader number="9" title="Technical Disclaimer & Notes" />
        <div className="grid gap-4 p-5 lg:grid-cols-3">
          <div className="grid gap-1.5">
            <Label htmlFor="nt-disclaimer">Technical Disclaimer</Label>
            <textarea
              id="nt-disclaimer"
              rows={4}
              value={value.technicalDisclaimer}
              onChange={(e) => setField("technicalDisclaimer", e.target.value)}
              className={textareaClass}
            />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="nt-conditions">Additional Conditions</Label>
            <textarea
              id="nt-conditions"
              rows={4}
              value={value.additionalConditions}
              onChange={(e) => setField("additionalConditions", e.target.value)}
              className={textareaClass}
            />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="nt-customer-notes">Customer Notes</Label>
            <textarea
              id="nt-customer-notes"
              rows={4}
              value={value.customerNotes}
              onChange={(e) => setField("customerNotes", e.target.value)}
              className={textareaClass}
            />
          </div>
        </div>
      </section>

      <div className="flex flex-wrap items-center justify-end gap-2 pb-4">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => {
            setErrors({});
            onReset();
          }}
        >
          <RotateCcw className="size-3.5" aria-hidden="true" />
          Clear form
        </Button>
        <Button type="button" variant="outline" size="sm" onClick={onPreview}>
          <Eye className="size-3.5" aria-hidden="true" />
          Preview &amp; Print
        </Button>
        <Button type="submit" size="sm">
          <Save className="size-3.5" aria-hidden="true" />
          {isEditingExisting ? "Update quotation" : "Save quotation"}
        </Button>
      </div>
    </form>
  );
}
