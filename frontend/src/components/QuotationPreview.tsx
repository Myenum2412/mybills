"use client";

import { Printer } from "lucide-react";

import { Button } from "@/components/ui/button";
import { formatMoney } from "@/lib/format";
import {
  calculateQuotationTotals,
  type QuotationData,
} from "@/lib/quotation";

interface QuotationPreviewProps {
  data: QuotationData;
  onBackToEdit: () => void;
}

function FieldRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="border-b border-border/70 py-1.5 text-sm last:border-b-0">
      <dt className="text-[11px] font-medium uppercase tracking-[0.06em] text-muted-foreground">
        {label}
      </dt>
      <dd className="mt-0.5 whitespace-pre-wrap text-foreground">
        {value.trim() || "—"}
      </dd>
    </div>
  );
}

export function QuotationPreview({
  data,
  onBackToEdit,
}: QuotationPreviewProps) {
  const totals = calculateQuotationTotals(data);

  const equipmentRows = data.equipmentItems.filter(
    (item) =>
      item.serialNumber.trim() ||
      item.description.trim() ||
      item.brand.trim() ||
      item.unit.trim() ||
      item.quantity.trim() ||
      item.supplyRate.trim() ||
      item.installationRate.trim(),
  );

  const lowSideRows = data.lowSideItems.filter(
    (item) =>
      item.description.trim() ||
      item.unit.trim() ||
      item.quantity.trim() ||
      item.supplyRate.trim() ||
      item.installationRate.trim(),
  );

  const scopeEntries = [
    ["Civil Works", data.civilWorks],
    ["Scaffolding", data.scaffolding],
    ["Electrical Power", data.electricalPower],
    ["Site Clearance", data.siteClearance],
    ["Equipment Lifting", data.equipmentLifting],
    ["Earthing Requirements", data.earthingRequirements],
    ["Single Phase Requirements", data.singlePhaseRequirements],
    ["Three Phase Requirements", data.threePhaseRequirements],
    ["Electrical Protection Requirements", data.electricalProtectionRequirements],
  ] as const;

  const lowSideNarratives = [
    ["Piping & Insulation", data.pipingAndInsulation],
    ["Copper Piping Description", data.copperPipingDescription],
    ["Electrical Communication Cabling", data.electricalCommunicationCabling],
    ["Drain Piping", data.drainPiping],
    ["Installation, Testing & Commissioning", data.installationTestingCommissioning],
  ] as const;

  return (
    <div className="space-y-4">
      <div className="no-print flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-card px-4 py-3">
        <p className="text-sm text-muted-foreground">
          Print-ready quotation preview. Use <strong className="text-foreground">Print / Export PDF</strong> and choose &ldquo;Save as PDF&rdquo;.
        </p>
        <div className="flex items-center gap-2">
          <Button type="button" variant="outline" size="sm" onClick={onBackToEdit}>
            Edit quotation
          </Button>
          <Button type="button" size="sm" onClick={() => window.print()}>
            <Printer className="size-3.5" aria-hidden="true" />
            Print / Export PDF
          </Button>
        </div>
      </div>

      <article className="quotation-print-sheet mx-auto w-full rounded-lg border border-border bg-white p-6 text-[#17211b] sm:p-8">
        <header className="flex flex-wrap items-start justify-between gap-4 border-b border-neutral-300 pb-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-neutral-500">
              Quotation
            </p>
            <h2 className="mt-1 text-2xl font-semibold tracking-tight text-neutral-900">
              {data.projectName.trim() || "Untitled Project"}
            </h2>
          </div>
          <dl className="grid grid-cols-2 gap-x-6 gap-y-1 text-sm">
            <dt className="text-neutral-500">Quotation No.</dt>
            <dd className="text-right font-medium text-neutral-900">
              {data.quotationNumber.trim() || "—"}
            </dd>
            <dt className="text-neutral-500">Date</dt>
            <dd className="text-right font-medium text-neutral-900">
              {data.quotationDate.trim() || "—"}
            </dd>
          </dl>
        </header>

        <section className="mt-5">
          <h3 className="mb-2 text-xs font-semibold uppercase tracking-[0.1em] text-neutral-600">
            1. Quotation Information
          </h3>
          <dl className="grid gap-x-6 gap-y-1 rounded-md border border-neutral-200 p-4 sm:grid-cols-2 lg:grid-cols-4">
            <FieldRow label="Customer Name" value={data.customerName} />
            <FieldRow label="Customer GST Number" value={data.customerGstNumber} />
            <FieldRow label="Project Location" value={data.projectLocation} />
            <FieldRow label="Unit Type" value={data.unitType} />
            <FieldRow label="Total TR Capacity" value={data.totalTrCapacity} />
          </dl>
        </section>

        <section className="mt-6">
          <h3 className="mb-2 text-xs font-semibold uppercase tracking-[0.1em] text-neutral-600">
            2. Equipment Details
          </h3>
          <div className="overflow-x-auto rounded-md border border-neutral-200">
            <table className="w-full border-collapse text-xs">
              <thead>
                <tr className="border-b border-neutral-200 bg-neutral-50 text-left uppercase tracking-[0.05em] text-neutral-600">
                  <th className="px-3 py-2 font-semibold">S.No</th>
                  <th className="px-3 py-2 font-semibold">Description</th>
                  <th className="px-3 py-2 font-semibold">Brand / Make</th>
                  <th className="px-3 py-2 font-semibold">Unit</th>
                  <th className="px-3 py-2 text-right font-semibold">Qty</th>
                  <th className="px-3 py-2 text-right font-semibold">Supply Rate</th>
                  <th className="px-3 py-2 text-right font-semibold">Supply Amt</th>
                  <th className="px-3 py-2 text-right font-semibold">Inst. Rate</th>
                  <th className="px-3 py-2 text-right font-semibold">Inst. Amt</th>
                  <th className="px-3 py-2 text-right font-semibold">Total</th>
                </tr>
              </thead>
              <tbody>
                {equipmentRows.length === 0 ? (
                  <tr>
                    <td colSpan={10} className="px-3 py-4 text-center text-neutral-500">
                      No equipment items entered.
                    </td>
                  </tr>
                ) : (
                  equipmentRows.map((item, idx) => {
                    const calc = totals.equipmentLines[item.id];
                    return (
                      <tr key={item.id} className="border-b border-neutral-200 last:border-b-0">
                        <td className="px-3 py-2">{item.serialNumber.trim() || idx + 1}</td>
                        <td className="px-3 py-2">{item.description.trim() || "—"}</td>
                        <td className="px-3 py-2">{item.brand.trim() || "—"}</td>
                        <td className="px-3 py-2">{item.unit.trim() || "—"}</td>
                        <td className="px-3 py-2 text-right tabular-nums">{item.quantity || "0"}</td>
                        <td className="px-3 py-2 text-right tabular-nums">{formatMoney(Number(item.supplyRate) || 0)}</td>
                        <td className="px-3 py-2 text-right tabular-nums">{formatMoney(calc?.supplyAmount ?? 0)}</td>
                        <td className="px-3 py-2 text-right tabular-nums">{formatMoney(Number(item.installationRate) || 0)}</td>
                        <td className="px-3 py-2 text-right tabular-nums">{formatMoney(calc?.installationAmount ?? 0)}</td>
                        <td className="px-3 py-2 text-right font-semibold tabular-nums">{formatMoney(calc?.totalAmount ?? 0)}</td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>

        <section className="mt-6">
          <h3 className="mb-2 text-xs font-semibold uppercase tracking-[0.1em] text-neutral-600">
            3. Low-Side Works
          </h3>
          {lowSideNarratives.some(([, value]) => value.trim()) && (
            <dl className="mb-3 grid gap-x-6 gap-y-1 rounded-md border border-neutral-200 p-4 sm:grid-cols-2">
              {lowSideNarratives
                .filter(([, value]) => value.trim())
                .map(([label, value]) => (
                  <FieldRow key={label} label={label} value={value} />
                ))}
            </dl>
          )}
          <div className="overflow-x-auto rounded-md border border-neutral-200">
            <table className="w-full border-collapse text-xs">
              <thead>
                <tr className="border-b border-neutral-200 bg-neutral-50 text-left uppercase tracking-[0.05em] text-neutral-600">
                  <th className="px-3 py-2 font-semibold">Work Description</th>
                  <th className="px-3 py-2 font-semibold">Unit</th>
                  <th className="px-3 py-2 text-right font-semibold">Qty</th>
                  <th className="px-3 py-2 text-right font-semibold">Supply Rate</th>
                  <th className="px-3 py-2 text-right font-semibold">Supply Amt</th>
                  <th className="px-3 py-2 text-right font-semibold">Inst. Rate</th>
                  <th className="px-3 py-2 text-right font-semibold">Inst. Amt</th>
                  <th className="px-3 py-2 text-right font-semibold">Total</th>
                </tr>
              </thead>
              <tbody>
                {lowSideRows.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-3 py-4 text-center text-neutral-500">
                      No low-side work items entered.
                    </td>
                  </tr>
                ) : (
                  lowSideRows.map((item) => {
                    const calc = totals.lowSideLines[item.id];
                    return (
                      <tr key={item.id} className="border-b border-neutral-200 last:border-b-0">
                        <td className="px-3 py-2">{item.description.trim() || "—"}</td>
                        <td className="px-3 py-2">{item.unit.trim() || "—"}</td>
                        <td className="px-3 py-2 text-right tabular-nums">{item.quantity || "0"}</td>
                        <td className="px-3 py-2 text-right tabular-nums">{formatMoney(Number(item.supplyRate) || 0)}</td>
                        <td className="px-3 py-2 text-right tabular-nums">{formatMoney(calc?.supplyAmount ?? 0)}</td>
                        <td className="px-3 py-2 text-right tabular-nums">{formatMoney(Number(item.installationRate) || 0)}</td>
                        <td className="px-3 py-2 text-right tabular-nums">{formatMoney(calc?.installationAmount ?? 0)}</td>
                        <td className="px-3 py-2 text-right font-semibold tabular-nums">{formatMoney(calc?.totalAmount ?? 0)}</td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>

        <section className="mt-6 grid gap-5 lg:grid-cols-2">
          <div>
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-[0.1em] text-neutral-600">
              4. Financial Summary
            </h3>
            <dl className="divide-y divide-neutral-200 rounded-md border border-neutral-200 text-sm">
              <div className="flex justify-between px-4 py-2">
                <dt className="text-neutral-600">Supply Subtotal</dt>
                <dd className="tabular-nums">{formatMoney(totals.supplySubtotal)}</dd>
              </div>
              <div className="flex justify-between px-4 py-2">
                <dt className="text-neutral-600">Installation Subtotal</dt>
                <dd className="tabular-nums">{formatMoney(totals.installationSubtotal)}</dd>
              </div>
              <div className="flex justify-between px-4 py-2">
                <dt className="text-neutral-600">Equipment Total</dt>
                <dd className="tabular-nums">{formatMoney(totals.equipmentTotal)}</dd>
              </div>
              <div className="flex justify-between px-4 py-2">
                <dt className="text-neutral-600">Low-Side Works Total</dt>
                <dd className="tabular-nums">{formatMoney(totals.lowSideTotal)}</dd>
              </div>
              <div className="flex justify-between px-4 py-2">
                <dt className="text-neutral-600">GST ({totals.gstPercentage}%)</dt>
                <dd className="tabular-nums">{formatMoney(totals.gstAmount)}</dd>
              </div>
              <div className="flex justify-between px-4 py-2">
                <dt className="text-neutral-600">Subtotal with GST</dt>
                <dd className="tabular-nums">{formatMoney(totals.subtotalWithGst)}</dd>
              </div>
              <div className="flex justify-between bg-neutral-50 px-4 py-2.5 font-semibold text-neutral-900">
                <dt>Grand Total Project Cost</dt>
                <dd className="tabular-nums">{formatMoney(totals.grandTotal)}</dd>
              </div>
            </dl>
          </div>

          <div>
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-[0.1em] text-neutral-600">
              5. Payment Terms
            </h3>
            <div className="overflow-x-auto rounded-md border border-neutral-200">
              <table className="w-full border-collapse text-sm">
                <thead>
                  <tr className="border-b border-neutral-200 bg-neutral-50 text-left text-xs uppercase tracking-[0.05em] text-neutral-600">
                    <th className="px-3 py-2 font-semibold">Term / Description</th>
                    <th className="px-3 py-2 text-right font-semibold">%</th>
                    <th className="px-3 py-2 text-right font-semibold">Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {data.paymentTerms.map((term) => (
                    <tr key={term.id} className="border-b border-neutral-200 last:border-b-0">
                      <td className="px-3 py-2">
                        <div className="font-medium text-neutral-900">
                          {term.label.trim() || "Payment Term"}
                        </div>
                        {term.description.trim() && (
                          <div className="text-xs text-neutral-500">{term.description}</div>
                        )}
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums">
                        {term.percentage.trim() ? `${term.percentage}%` : "0%"}
                      </td>
                      <td className="px-3 py-2 text-right font-medium tabular-nums">
                        {formatMoney(totals.paymentAmounts[term.id] ?? 0)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>

        <section className="mt-6 grid gap-5 lg:grid-cols-2">
          <div>
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-[0.1em] text-neutral-600">
              6. Warranty Details
            </h3>
            <dl className="grid gap-x-6 gap-y-1 rounded-md border border-neutral-200 p-4 sm:grid-cols-2">
              <FieldRow label="Warranty Type" value={data.warrantyType} />
              <FieldRow label="Warranty Duration" value={data.warrantyDuration} />
              <FieldRow label="Warranty Start Date" value={data.warrantyStartDate} />
              <div className="sm:col-span-2">
                <FieldRow label="Warranty Conditions" value={data.warrantyConditions} />
              </div>
            </dl>
          </div>

          <div>
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-[0.1em] text-neutral-600">
              7. Bank Details
            </h3>
            <dl className="grid gap-x-6 gap-y-1 rounded-md border border-neutral-200 p-4 sm:grid-cols-2">
              <FieldRow label="Account Name" value={data.bankAccountName} />
              <FieldRow label="Bank Name" value={data.bankName} />
              <FieldRow label="Account Number" value={data.bankAccountNumber} />
              <FieldRow label="Branch" value={data.bankBranch} />
              <FieldRow label="IFSC Code" value={data.bankIfscCode} />
            </dl>
          </div>
        </section>

        <section className="mt-6">
          <h3 className="mb-2 text-xs font-semibold uppercase tracking-[0.1em] text-neutral-600">
            8. Customer Scope &amp; Responsibilities
          </h3>
          <dl className="grid gap-x-6 gap-y-1 rounded-md border border-neutral-200 p-4 sm:grid-cols-2 lg:grid-cols-3">
            {scopeEntries.map(([label, value]) => (
              <FieldRow key={label} label={label} value={value} />
            ))}
          </dl>
        </section>

        <section className="mt-6">
          <h3 className="mb-2 text-xs font-semibold uppercase tracking-[0.1em] text-neutral-600">
            9. Technical Disclaimer &amp; Notes
          </h3>
          <dl className="grid gap-y-1 rounded-md border border-neutral-200 p-4">
            <FieldRow label="Technical Disclaimer" value={data.technicalDisclaimer} />
            <FieldRow label="Additional Conditions" value={data.additionalConditions} />
            <FieldRow label="Customer Notes" value={data.customerNotes} />
          </dl>
        </section>
      </article>
    </div>
  );
}
