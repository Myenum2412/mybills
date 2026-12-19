"use client";

import * as React from "react";
import Link from "next/link";
import { Download, Printer, Search } from "lucide-react";

import { useApp } from "@/components/AppProvider";
import { useAuth } from "@/components/AuthProvider";
import { TableBulkBar } from "@/components/TableBulkBar";
import Stats07 from "@/components/stats-07";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { api } from "@/lib/api";
import { loadCustomers } from "@/lib/customers";
import { formatMoney, statusLabel } from "@/lib/format";
import { getPettyCashAmount, loadPettyCashEntries } from "@/lib/petty-cash";
import { calculateQuotationTotals, loadQuotations } from "@/lib/quotation";
import { getStockStatus, getStockValue, loadStockItems } from "@/lib/stocks";
import type { Bill } from "@/lib/types";

function downloadCsv(filename: string, headers: string[], rows: string[][]) {
  const escape = (v: string) => `"${v.replaceAll('"', '""')}"`;
  const csv = [
    headers.map(escape).join(","),
    ...rows.map((r) => r.map(escape).join(",")),
  ].join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

function ReportsInner({ orgId }: { orgId: number }) {
  const { notify, version } = useApp();
  const [invoices, setInvoices] = React.useState<Bill[]>([]);
  const [query, setQuery] = React.useState("");
  const [selectedModules, setSelectedModules] = React.useState<Set<string>>(
    () => new Set(),
  );

  React.useEffect(() => {
    let cancelled = false;
    api
      .listBills({ status: "all", sort: "dueDate", order: "desc" })
      .then((res) => {
        if (!cancelled) setInvoices(res.bills);
      })
      .catch(() => {
        // Keep empty list if API is temporarily unreachable.
      });
    return () => {
      cancelled = true;
    };
  }, [orgId, version]);

  const quotations = React.useMemo(() => loadQuotations(orgId), [orgId]);
  const customers = React.useMemo(() => loadCustomers(orgId), [orgId]);
  const stocks = React.useMemo(() => loadStockItems(orgId), [orgId]);
  const pettyCash = React.useMemo(() => loadPettyCashEntries(orgId), [orgId]);

  const invoiceTotal = invoices.reduce((s, b) => s + b.amount, 0);
  const invoicePaid = invoices
    .filter((b) => b.status === "paid")
    .reduce((s, b) => s + b.amount, 0);
  const invoiceOverdueCount = invoices.filter(
    (b) => b.status === "overdue",
  ).length;

  const quotationTotal = quotations.reduce(
    (s, q) => s + calculateQuotationTotals(q).grandTotal,
    0,
  );
  const activeCustomers = customers.filter((c) => c.status === "Active").length;
  const stockValue = stocks.reduce((s, i) => s + getStockValue(i), 0);
  const lowStockCount = stocks.filter(
    (i) => getStockStatus(i) !== "In stock",
  ).length;

  const cashIn = pettyCash
    .filter((e) => e.type === "Cash In")
    .reduce((s, e) => s + getPettyCashAmount(e), 0);
  const cashOut = pettyCash
    .filter((e) => e.type === "Cash Out")
    .reduce((s, e) => s + getPettyCashAmount(e), 0);
  const cashBalance = cashIn - cashOut;

  const summaryRows = [
    {
      module: "Invoices",
      href: "/invoices",
      records: invoices.length,
      value: invoiceTotal,
      detail: `${formatMoney(invoicePaid)} paid · ${invoiceOverdueCount} overdue`,
      exportCsv: () => {
        downloadCsv(
          "invoices-report.csv",
          ["Title", "Vendor", "Category", "Due Date", "Amount", "Status"],
          invoices.map((b) => [
            b.title,
            b.vendor,
            b.category,
            b.dueDate,
            b.amount.toFixed(2),
            statusLabel(b.status),
          ]),
        );
        notify("Exported invoices report");
      },
    },
    {
      module: "Quotations",
      href: "/quotations",
      records: quotations.length,
      value: quotationTotal,
      detail: `${quotations.filter((q) => Number(q.gstPercentage) > 0).length} with GST`,
      exportCsv: () => {
        downloadCsv(
          "quotations-report.csv",
          ["Quotation No.", "Date", "Customer", "Project", "Grand Total"],
          quotations.map((q) => [
            q.quotationNumber,
            q.quotationDate,
            q.customerName,
            q.projectName,
            calculateQuotationTotals(q).grandTotal.toFixed(2),
          ]),
        );
        notify("Exported quotations report");
      },
    },
    {
      module: "Customers",
      href: "/customers",
      records: customers.length,
      value: null,
      detail: `${activeCustomers} active · ${customers.length - activeCustomers} inactive`,
      exportCsv: () => {
        downloadCsv(
          "customers-report.csv",
          ["Customer", "Contact", "Phone", "Email", "GST Number", "City", "Status"],
          customers.map((c) => [
            c.customerName,
            c.contactPerson,
            c.phone,
            c.email,
            c.gstNumber,
            c.city,
            c.status,
          ]),
        );
        notify("Exported customers report");
      },
    },
    {
      module: "Stocks",
      href: "/stocks",
      records: stocks.length,
      value: stockValue,
      detail: `${lowStockCount} low / out of stock`,
      exportCsv: () => {
        downloadCsv(
          "stocks-report.csv",
          ["Item", "SKU", "Category", "Qty", "Unit", "Purchase Rate", "Value", "Status"],
          stocks.map((i) => [
            i.itemName,
            i.sku,
            i.category,
            i.quantity,
            i.unit,
            i.purchaseRate,
            getStockValue(i).toFixed(2),
            getStockStatus(i),
          ]),
        );
        notify("Exported stocks report");
      },
    },
    {
      module: "Petty Cash",
      href: "/petty-cash",
      records: pettyCash.length,
      value: cashBalance,
      detail: `In ${formatMoney(cashIn)} · Out ${formatMoney(cashOut)}`,
      exportCsv: () => {
        downloadCsv(
          "petty-cash-report.csv",
          ["Voucher No.", "Date", "Type", "Description", "Party", "Mode", "Amount"],
          pettyCash.map((e) => [
            e.voucherNumber,
            e.date,
            e.type,
            e.description,
            e.party,
            e.paymentMode,
            e.amount,
          ]),
        );
        notify("Exported petty cash report");
      },
    },
  ];

  const filteredRows = summaryRows.filter((row) => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return (
      row.module.toLowerCase().includes(q) ||
      row.detail.toLowerCase().includes(q)
    );
  });

  const selectedRows = filteredRows.filter((row) =>
    selectedModules.has(row.module),
  );
  const allSelected =
    filteredRows.length > 0 && selectedRows.length === filteredRows.length;
  const someSelected = selectedRows.length > 0 && !allSelected;

  function toggleAll(checked: boolean) {
    setSelectedModules(
      checked ? new Set(filteredRows.map((row) => row.module)) : new Set(),
    );
  }

  function toggleRow(moduleName: string, checked: boolean) {
    setSelectedModules((prev) => {
      const next = new Set(prev);
      if (checked) next.add(moduleName);
      else next.delete(moduleName);
      return next;
    });
  }

  function exportSelectedSummary() {
    downloadCsv(
      "workspace-summary-selected.csv",
      ["Module", "Records", "Value (INR)", "Details"],
      selectedRows.map((row) => [
        row.module,
        String(row.records),
        row.value !== null ? row.value.toFixed(2) : "",
        row.detail,
      ]),
    );
    notify(
      `Exported ${selectedRows.length} report${selectedRows.length === 1 ? "" : "s"}`,
    );
  }

  function exportAllSummary() {
    downloadCsv(
      "workspace-summary-report.csv",
      ["Module", "Records", "Value (INR)", "Details"],
      summaryRows.map((row) => [
        row.module,
        String(row.records),
        row.value !== null ? row.value.toFixed(2) : "",
        row.detail,
      ]),
    );
    notify("Exported workspace summary");
  }

  return (
    <div className="page">
      <header className="no-print mb-6 grid grid-cols-1 items-center gap-4 lg:grid-cols-[1fr_minmax(260px,360px)_1fr]">
        <div>
          <p className="eyebrow">Analytics</p>
          <h1
            className="text-[clamp(34px,4vw,44px)] leading-[1.05] font-normal tracking-[-0.01em]"
            style={{ fontFamily: "var(--font-display)" }}
          >
            Reports
          </h1>
          <p className="page-sub">
            Live summaries and downloadable CSV exports across every module.
          </p>
        </div>

        <div className="relative mx-auto w-full max-w-sm">
          <Search
            className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search reports…"
            aria-label="Search reports"
            className="h-9 bg-card pl-8 text-sm"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2 lg:justify-end">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => window.print()}
          >
            <Printer className="size-3.5" aria-hidden="true" />
            Print
          </Button>
          <Button type="button" size="sm" onClick={exportAllSummary}>
            <Download className="size-3.5" aria-hidden="true" />
            Export summary
          </Button>
        </div>
      </header>

      <Stats07
        ariaLabel="Report statistics"
        items={[
          {
            name: "Invoices total",
            percent: invoiceTotal > 0 ? (invoicePaid / invoiceTotal) * 100 : 0,
            value: formatMoney(invoiceTotal),
            detail: `${invoices.length} invoices`,
            fill: "var(--chart-1)",
          },
          {
            name: "Quotations value",
            percent: quotationTotal > 0 ? 100 : 0,
            value: formatMoney(quotationTotal),
            detail: `${quotations.length} quotations`,
            fill: "var(--chart-2)",
          },
          {
            name: "Inventory value",
            percent: stockValue > 0 ? 100 : 0,
            value: formatMoney(stockValue),
            detail: `${stocks.length} stock items`,
            fill: "var(--chart-3)",
          },
          {
            name: "Petty cash",
            percent: cashIn > 0 ? Math.max(0, (cashBalance / cashIn) * 100) : 0,
            value: formatMoney(cashBalance),
            detail: `${pettyCash.length} entries`,
            fill: "var(--chart-4)",
          },
        ]}
      />

      <div className="flex flex-1 flex-col overflow-hidden rounded-lg border border-border bg-card shadow-[var(--shadow-card)]">
        <TableBulkBar
          count={selectedRows.length}
          onClear={() => setSelectedModules(new Set())}
          onExport={exportSelectedSummary}
          exportLabel="Export selected CSV"
        />
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="border-b border-border bg-muted/40 text-left text-xs uppercase tracking-[0.05em] text-muted-foreground">
                <th className="no-print w-10 py-3 pl-4">
                  <Checkbox
                    checked={
                      allSelected
                        ? true
                        : someSelected
                          ? "indeterminate"
                          : false
                    }
                    onCheckedChange={(checked) => toggleAll(checked === true)}
                    aria-label="Select all report rows"
                  />
                </th>
                <th className="px-4 py-3 font-medium">Module</th>
                <th className="px-4 py-3 text-right font-medium">Records</th>
                <th className="px-4 py-3 text-right font-medium">Total / Balance</th>
                <th className="px-4 py-3 font-medium">Breakdown</th>
                <th className="no-print px-4 py-3 text-right font-medium">
                  Export
                </th>
              </tr>
            </thead>
            <tbody>
              {filteredRows.map((row) => (
                <tr
                  key={row.module}
                  data-state={
                    selectedModules.has(row.module) ? "selected" : undefined
                  }
                  className="border-b border-border last:border-b-0 hover:bg-muted/20 data-[state=selected]:bg-muted/35"
                >
                  <td className="no-print w-10 py-3.5 pl-4">
                    <Checkbox
                      checked={selectedModules.has(row.module)}
                      onCheckedChange={(checked) =>
                        toggleRow(row.module, checked === true)
                      }
                      aria-label={`Select ${row.module}`}
                    />
                  </td>
                  <td className="px-4 py-3.5 font-medium text-foreground">
                    <Link
                      href={row.href}
                      className="hover:text-primary hover:underline"
                    >
                      {row.module}
                    </Link>
                  </td>
                  <td className="px-4 py-3.5 text-right tabular-nums text-foreground">
                    {row.records}
                  </td>
                  <td className="px-4 py-3.5 text-right font-medium tabular-nums text-foreground">
                    {row.value !== null ? formatMoney(row.value) : "—"}
                  </td>
                  <td className="px-4 py-3.5 text-muted-foreground">
                    {row.detail}
                  </td>
                  <td className="no-print px-4 py-3.5 text-right">
                    <Button
                      type="button"
                      variant="outline"
                      size="xs"
                      onClick={row.exportCsv}
                    >
                      <Download className="size-3" aria-hidden="true" />
                      CSV
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

export default function ReportsPage() {
  const { auth } = useAuth();
  const orgId = auth?.activeOrgId ?? auth?.organizations[0]?.id ?? 0;
  if (!auth || !orgId) return null;
  return <ReportsInner key={orgId} orgId={orgId} />;
}
