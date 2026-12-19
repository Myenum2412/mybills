"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Eye, FilePlus2, Pencil, Search, Trash2 } from "lucide-react";

import { useApp } from "@/components/AppProvider";
import { useAuth } from "@/components/AuthProvider";
import {
  downloadTableCsv,
  isInteractiveRowClick,
  TableBulkBar,
} from "@/components/TableBulkBar";
import Stats07 from "@/components/stats-07";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { formatMoney } from "@/lib/format";
import {
  calculateQuotationTotals,
  loadQuotations,
  saveQuotations,
  type QuotationData,
} from "@/lib/quotation";

function QuotationsListInner({ orgId }: { orgId: number }) {
  const router = useRouter();
  const { notify } = useApp();
  const [saved, setSaved] = React.useState<QuotationData[]>(() =>
    loadQuotations(orgId),
  );
  const [query, setQuery] = React.useState("");
  const [selectedIds, setSelectedIds] = React.useState<Set<string>>(
    () => new Set(),
  );

  const totalValue = React.useMemo(
    () =>
      saved.reduce(
        (sum, item) => sum + calculateQuotationTotals(item).grandTotal,
        0,
      ),
    [saved],
  );
  const withGstCount = React.useMemo(
    () => saved.filter((item) => Number(item.gstPercentage) > 0).length,
    [saved],
  );
  const withPaymentCount = React.useMemo(
    () =>
      saved.filter((item) =>
        item.paymentTerms.some((t) => Number(t.percentage) > 0),
      ).length,
    [saved],
  );
  const pct = (part: number) =>
    saved.length > 0 ? (part / saved.length) * 100 : 0;

  const filteredSaved = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return saved;
    return saved.filter(
      (item) =>
        item.quotationNumber.toLowerCase().includes(q) ||
        item.customerName.toLowerCase().includes(q) ||
        item.projectName.toLowerCase().includes(q) ||
        item.projectLocation.toLowerCase().includes(q),
    );
  }, [saved, query]);

  const selectedRows = filteredSaved.filter((q) => selectedIds.has(q.id));
  const allSelected =
    filteredSaved.length > 0 && selectedRows.length === filteredSaved.length;
  const someSelected = selectedRows.length > 0 && !allSelected;

  function toggleAll(checked: boolean) {
    setSelectedIds(
      checked ? new Set(filteredSaved.map((q) => q.id)) : new Set(),
    );
  }

  function toggleRow(id: string, checked: boolean) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (checked) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  function handleBulkExport() {
    downloadTableCsv(
      "quotations-selected.csv",
      ["Quotation No.", "Date", "Customer", "Project", "Grand Total"],
      selectedRows.map((q) => [
        q.quotationNumber,
        q.quotationDate,
        q.customerName,
        q.projectName,
        calculateQuotationTotals(q).grandTotal.toFixed(2),
      ]),
    );
    notify(
      `Exported ${selectedRows.length} quotation${selectedRows.length === 1 ? "" : "s"}`,
    );
  }

  function handleBulkDelete() {
    const idsToDelete = new Set(selectedRows.map((q) => q.id));
    const nextList = saved.filter((q) => !idsToDelete.has(q.id));
    try {
      saveQuotations(orgId, nextList);
      setSaved(nextList);
      setSelectedIds(new Set());
      notify(
        `Deleted ${idsToDelete.size} quotation${idsToDelete.size === 1 ? "" : "s"}`,
      );
    } catch {
      notify("Couldn't delete quotations in this browser", "error");
    }
  }

  function handleDeleteSaved(id: string) {
    const nextList = saved.filter((item) => item.id !== id);
    try {
      saveQuotations(orgId, nextList);
      setSaved(nextList);
      setSelectedIds((prev) => {
        const copy = new Set(prev);
        copy.delete(id);
        return copy;
      });
      notify("Quotation deleted");
    } catch {
      notify("Couldn't delete quotation in this browser", "error");
    }
  }

  return (
    <div className="page">
      <header className="mb-6 grid grid-cols-1 items-center gap-4 lg:grid-cols-[1fr_minmax(260px,360px)_1fr]">
        <div>
          <p className="eyebrow">Sales</p>
          <h1
            className="text-[clamp(34px,4vw,44px)] leading-[1.05] font-normal tracking-[-0.01em]"
            style={{ fontFamily: "var(--font-display)" }}
          >
            Quotations
          </h1>
          <p className="page-sub">
            Prepare, calculate, save, preview, and print equipment and
            installation quotations.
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
            placeholder="Search saved quotations…"
            aria-label="Search saved quotations"
            className="h-9 bg-card pl-8 text-sm"
          />
        </div>

        <div className="flex items-center gap-2 lg:justify-end">
          <Button size="sm" asChild>
            <Link href="/quotations/new">
              <FilePlus2 className="size-3.5" aria-hidden="true" />
              New quotation
            </Link>
          </Button>
        </div>
      </header>

      <Stats07
        ariaLabel="Quotation statistics"
        items={[
          {
            name: "Saved quotes",
            percent: saved.length > 0 ? 100 : 0,
            value: String(saved.length),
            detail:
              saved.length === 1
                ? "1 saved quotation"
                : `${saved.length} saved quotations`,
            fill: "var(--chart-1)",
          },
          {
            name: "Total value",
            percent: totalValue > 0 ? 100 : 0,
            value: formatMoney(totalValue),
            detail: "Combined project total",
            fill: "var(--chart-2)",
          },
          {
            name: "With GST",
            percent: pct(withGstCount),
            value: String(withGstCount),
            detail: `${withGstCount} of ${saved.length}`,
            fill: "var(--chart-3)",
          },
          {
            name: "Payment plan",
            percent: pct(withPaymentCount),
            value: String(withPaymentCount),
            detail: `${withPaymentCount} configured`,
            fill: "var(--chart-4)",
          },
        ]}
      />

      <div className="flex flex-1 flex-col overflow-hidden rounded-lg border border-border bg-card shadow-[var(--shadow-card)]">
        {filteredSaved.length === 0 ? (
          <div className="empty-state flex-1">
            <div className="empty-icon">
              <FilePlus2 className="size-5" aria-hidden="true" />
            </div>
            <h3>
              {saved.length === 0
                ? "No saved quotations yet"
                : "No quotations match your search"}
            </h3>
            <p>
              {saved.length === 0
                ? "Open the quotation form on a separate page to create and calculate a new quotation."
                : "Try a different quotation number, customer, or project name."}
            </p>
            {saved.length === 0 && (
              <Button size="sm" className="mt-3" asChild>
                <Link href="/quotations/new">
                  <FilePlus2 className="size-3.5" aria-hidden="true" />
                  New quotation
                </Link>
              </Button>
            )}
          </div>
        ) : (
          <>
            <TableBulkBar
              count={selectedRows.length}
              onClear={() => setSelectedIds(new Set())}
              onExport={handleBulkExport}
              onDelete={handleBulkDelete}
            />
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-sm">
                <thead>
                  <tr className="border-b border-border bg-muted/40 text-left text-xs uppercase tracking-[0.05em] text-muted-foreground">
                    <th className="w-10 py-3 pl-4">
                      <Checkbox
                        checked={
                          allSelected
                            ? true
                            : someSelected
                              ? "indeterminate"
                              : false
                        }
                        onCheckedChange={(checked) =>
                          toggleAll(checked === true)
                        }
                        aria-label="Select all quotations"
                      />
                    </th>
                    <th className="px-4 py-3 font-medium">Quotation No.</th>
                  <th className="px-4 py-3 font-medium">Date</th>
                  <th className="px-4 py-3 font-medium">Customer</th>
                  <th className="px-4 py-3 font-medium">Project</th>
                  <th className="px-4 py-3 text-right font-medium">
                    Grand Total
                  </th>
                  <th className="px-4 py-3 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredSaved.map((item) => {
                  const grandTotal =
                    calculateQuotationTotals(item).grandTotal;
                  return (
                    <tr
                      key={item.id}
                      data-state={selectedIds.has(item.id) ? "selected" : undefined}
                      onClick={(event) => {
                        if (isInteractiveRowClick(event.target)) return;
                        router.push(
                          `/quotations/view?id=${encodeURIComponent(item.id)}`,
                        );
                      }}
                      className="cursor-pointer border-b border-border last:border-b-0 hover:bg-muted/20 data-[state=selected]:bg-muted/35"
                    >
                      <td
                        className="w-10 py-3 pl-4"
                        onClick={(event) => event.stopPropagation()}
                      >
                        <Checkbox
                          checked={selectedIds.has(item.id)}
                          onCheckedChange={(checked) =>
                            toggleRow(item.id, checked === true)
                          }
                          aria-label={`Select ${item.quotationNumber}`}
                        />
                      </td>
                      <td className="px-4 py-3 font-medium text-foreground">
                        <Link
                          href={`/quotations/view?id=${encodeURIComponent(item.id)}`}
                          className="hover:text-primary hover:underline"
                        >
                          {item.quotationNumber}
                        </Link>
                      </td>
                      <td className="px-4 py-3 text-muted-foreground tabular-nums">
                        {item.quotationDate}
                      </td>
                      <td className="px-4 py-3 text-foreground">
                        {item.customerName}
                      </td>
                      <td className="px-4 py-3 text-muted-foreground">
                        {item.projectName}
                      </td>
                      <td className="px-4 py-3 text-right font-medium text-foreground tabular-nums">
                        {formatMoney(grandTotal)}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex justify-end gap-1">
                          <Link
                            href={`/quotations/view?id=${encodeURIComponent(item.id)}`}
                            aria-label={`View ${item.quotationNumber}`}
                            className="icon-btn size-8"
                            title="View & Print"
                          >
                            <Eye className="size-4" aria-hidden="true" />
                          </Link>
                          <Link
                            href={`/quotations/new?id=${encodeURIComponent(item.id)}`}
                            aria-label={`Edit ${item.quotationNumber}`}
                            className="icon-btn size-8"
                            title="Edit"
                          >
                            <Pencil className="size-4" aria-hidden="true" />
                          </Link>
                          <button
                            type="button"
                            onClick={() => handleDeleteSaved(item.id)}
                            aria-label={`Delete ${item.quotationNumber}`}
                            className="icon-btn size-8 hover:text-destructive"
                            title="Delete"
                          >
                            <Trash2 className="size-4" aria-hidden="true" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          </>
        )}
      </div>
    </div>
  );
}

export default function QuotationsPage() {
  const { auth } = useAuth();
  const orgId = auth?.activeOrgId ?? auth?.organizations[0]?.id ?? 0;
  if (!auth || !orgId) return null;
  return <QuotationsListInner key={orgId} orgId={orgId} />;
}
