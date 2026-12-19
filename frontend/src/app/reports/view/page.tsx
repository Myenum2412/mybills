"use client";

import * as React from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Download, ExternalLink } from "lucide-react";

import { useApp } from "@/components/AppProvider";
import { useAuth } from "@/components/AuthProvider";
import { downloadTableCsv } from "@/components/TableBulkBar";
import { ViewRecordLayout } from "@/components/ViewRecordLayout";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { loadCustomers } from "@/lib/customers";
import { formatDate, formatMoney, statusLabel } from "@/lib/format";
import { getPettyCashAmount, loadPettyCashEntries } from "@/lib/petty-cash";
import { calculateQuotationTotals, loadQuotations } from "@/lib/quotation";
import { getStockStatus, getStockValue, loadStockItems } from "@/lib/stocks";
import type { Bill } from "@/lib/types";

interface ReportConfig {
  title: string;
  subtitle: string;
  moduleHref: string;
  moduleLabel: string;
  filename: string;
  headers: string[];
  rows: string[][];
}

function ReportViewInner({ orgId }: { orgId: number }) {
  const params = useSearchParams();
  const { notify, version } = useApp();
  const mod = (params.get("module") ?? "").toLowerCase();

  const [invoices, setInvoices] = React.useState<Bill[]>([]);

  React.useEffect(() => {
    if (mod !== "invoices") return;
    let cancelled = false;
    api
      .listBills({ status: "all", sort: "dueDate", order: "desc" })
      .then((res) => {
        if (!cancelled) setInvoices(res.bills);
      })
      .catch(() => {
        // Keep empty list if API is unreachable.
      });
    return () => {
      cancelled = true;
    };
  }, [mod, orgId, version]);

  const config = React.useMemo<ReportConfig | null>(() => {
    switch (mod) {
      case "invoices":
        return {
          title: "Invoices Report",
          subtitle: `${invoices.length} invoice records`,
          moduleHref: "/invoices",
          moduleLabel: "Open Invoices",
          filename: "invoices-report.csv",
          headers: ["Title", "Vendor", "Category", "Due Date", "Amount", "Status"],
          rows: invoices.map((b) => [
            b.title,
            b.vendor,
            b.category,
            formatDate(b.dueDate),
            formatMoney(b.amount),
            statusLabel(b.status),
          ]),
        };
      case "quotations": {
        const list = loadQuotations(orgId);
        return {
          title: "Quotations Report",
          subtitle: `${list.length} saved quotations`,
          moduleHref: "/quotations",
          moduleLabel: "Open Quotations",
          filename: "quotations-report.csv",
          headers: ["Quotation No.", "Date", "Customer", "Project", "GST %", "Grand Total"],
          rows: list.map((q) => [
            q.quotationNumber,
            q.quotationDate,
            q.customerName,
            q.projectName,
            q.gstPercentage ? `${q.gstPercentage}%` : "0%",
            formatMoney(calculateQuotationTotals(q).grandTotal),
          ]),
        };
      }
      case "customers": {
        const list = loadCustomers(orgId);
        return {
          title: "Customers Report",
          subtitle: `${list.length} customer records`,
          moduleHref: "/customers",
          moduleLabel: "Open Customers",
          filename: "customers-report.csv",
          headers: ["Customer", "Contact", "Phone", "Email", "GST Number", "City", "Status"],
          rows: list.map((c) => [
            c.customerName,
            c.contactPerson,
            c.phone,
            c.email,
            c.gstNumber,
            c.city,
            c.status,
          ]),
        };
      }
      case "stocks": {
        const list = loadStockItems(orgId);
        return {
          title: "Stocks Report",
          subtitle: `${list.length} inventory items`,
          moduleHref: "/stocks",
          moduleLabel: "Open Stocks",
          filename: "stocks-report.csv",
          headers: ["Item", "SKU", "Category", "Qty", "Purchase Rate", "Value", "Status"],
          rows: list.map((i) => [
            i.itemName,
            i.sku,
            i.category,
            `${i.quantity || "0"} ${i.unit}`,
            i.purchaseRate ? formatMoney(Number(i.purchaseRate)) : "—",
            formatMoney(getStockValue(i)),
            getStockStatus(i),
          ]),
        };
      }
      case "petty-cash": {
        const list = loadPettyCashEntries(orgId);
        return {
          title: "Petty Cash Report",
          subtitle: `${list.length} voucher entries`,
          moduleHref: "/petty-cash",
          moduleLabel: "Open Petty Cash",
          filename: "petty-cash-report.csv",
          headers: ["Voucher No.", "Date", "Type", "Description", "Party", "Mode", "Amount"],
          rows: list.map((e) => [
            e.voucherNumber,
            e.date,
            e.type,
            e.description,
            e.party,
            e.paymentMode,
            `${e.type === "Cash Out" ? "−" : "+"}${formatMoney(getPettyCashAmount(e))}`,
          ]),
        };
      }
      default:
        return null;
    }
  }, [mod, orgId, invoices]);

  if (!config) {
    return (
      <ViewRecordLayout
        eyebrow="Report"
        title="Report not found"
        backHref="/reports"
        backLabel="All reports"
      >
        <div className="rounded-lg border border-border bg-card p-8 text-center">
          <p className="text-sm text-muted-foreground">
            Choose a module from the Reports page to view its full table.
          </p>
        </div>
      </ViewRecordLayout>
    );
  }

  return (
    <ViewRecordLayout
      eyebrow="Report Details"
      title={config.title}
      subtitle={config.subtitle}
      backHref="/reports"
      backLabel="All reports"
      actions={
        <>
          <Button type="button" variant="outline" size="sm" asChild>
            <Link href={config.moduleHref}>
              <ExternalLink className="size-3.5" aria-hidden="true" />
              {config.moduleLabel}
            </Link>
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={() => {
              downloadTableCsv(config.filename, config.headers, config.rows);
              notify(`Exported ${config.title.toLowerCase()}`);
            }}
          >
            <Download className="size-3.5" aria-hidden="true" />
            Export CSV
          </Button>
        </>
      }
    >
      <div className="flex flex-1 flex-col overflow-hidden rounded-lg border border-border bg-card shadow-[var(--shadow-card)]">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="border-b border-border bg-muted/40 text-left text-xs uppercase tracking-[0.05em] text-muted-foreground">
                {config.headers.map((header) => (
                  <th key={header} className="px-4 py-3 font-medium">
                    {header}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {config.rows.length === 0 ? (
                <tr>
                  <td
                    colSpan={config.headers.length}
                    className="px-4 py-10 text-center text-muted-foreground"
                  >
                    No records found in this report.
                  </td>
                </tr>
              ) : (
                config.rows.map((cells, idx) => (
                  <tr
                    key={idx}
                    className="border-b border-border last:border-b-0 hover:bg-muted/20"
                  >
                    {cells.map((cell, cIdx) => (
                      <td
                        key={cIdx}
                        className="px-4 py-3 text-foreground tabular-nums"
                      >
                        {cell || "—"}
                      </td>
                    ))}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </ViewRecordLayout>
  );
}

function ReportViewContent() {
  const { auth } = useAuth();
  const orgId = auth?.activeOrgId ?? auth?.organizations[0]?.id ?? 0;
  if (!auth || !orgId) return null;
  return <ReportViewInner key={orgId} orgId={orgId} />;
}

export default function ReportViewPage() {
  return (
    <React.Suspense fallback={null}>
      <ReportViewContent />
    </React.Suspense>
  );
}
