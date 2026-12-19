"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Eye,
  Pencil,
  Plus,
  Search,
  Trash2,
  WalletIcon,
} from "lucide-react";

import { useApp } from "@/components/AppProvider";
import { useAuth } from "@/components/AuthProvider";
import {
  downloadTableCsv,
  isInteractiveRowClick,
  TableBulkBar,
} from "@/components/TableBulkBar";
import Stats07 from "@/components/stats-07";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  currentMonthParam,
  formatMoney,
  formatMonthYear,
  shiftMonth,
} from "@/lib/format";
import {
  computeMonthCashSummary,
  getPettyCashAmount,
  loadOpeningBalances,
  loadPettyCashEntries,
  saveOpeningBalance,
  savePettyCashEntries,
  type OpeningBalanceMap,
  type PettyCashEntry,
} from "@/lib/petty-cash";

function PettyCashListInner({ orgId }: { orgId: number }) {
  const router = useRouter();
  const { notify } = useApp();
  const [entries, setEntries] = React.useState<PettyCashEntry[]>(() =>
    loadPettyCashEntries(orgId),
  );
  const [openingBalances, setOpeningBalances] = React.useState<OpeningBalanceMap>(
    () => loadOpeningBalances(orgId),
  );
  const [month, setMonth] = React.useState<string>(() => currentMonthParam());
  const [showAllMonths, setShowAllMonths] = React.useState(false);
  const [query, setQuery] = React.useState("");
  const [selectedIds, setSelectedIds] = React.useState<Set<string>>(
    () => new Set(),
  );

  const monthSummary = React.useMemo(
    () => computeMonthCashSummary(entries, openingBalances, month),
    [entries, openingBalances, month],
  );
  const [openingInput, setOpeningInput] = React.useState<string>(() =>
    monthSummary.openingSource === "none"
      ? ""
      : String(monthSummary.openingBalance),
  );

  const nextMonth = shiftMonth(month, 1);

  function selectMonth(target: string) {
    const summary = computeMonthCashSummary(entries, openingBalances, target);
    setMonth(target);
    setShowAllMonths(false);
    setOpeningInput(
      summary.openingSource === "none" ? "" : String(summary.openingBalance),
    );
    setSelectedIds(new Set());
  }

  function handleSaveOpening(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = openingInput.trim();
    const numeric = Number(trimmed);
    if (!trimmed || !Number.isFinite(numeric)) {
      notify("Enter a valid opening balance amount", "error");
      return;
    }
    const next = saveOpeningBalance(orgId, month, numeric);
    setOpeningBalances(next);
    notify(
      `Saved opening balance (${formatMoney(numeric)}) for ${formatMonthYear(month)}`,
    );
  }

  function handleCarryForward() {
    const closing = monthSummary.closingBalance;
    const next = saveOpeningBalance(orgId, nextMonth, closing);
    setOpeningBalances(next);
    notify(
      `Carried forward ${formatMoney(closing)} as ${formatMonthYear(nextMonth)} opening balance`,
    );
    setMonth(nextMonth);
    setShowAllMonths(false);
    setOpeningInput(String(Number(closing.toFixed(2))));
    setSelectedIds(new Set());
  }

  const scopedEntries = showAllMonths ? entries : monthSummary.entries;
  const cashInRows = scopedEntries.filter((e) => e.type === "Cash In");
  const cashOutRows = scopedEntries.filter((e) => e.type === "Cash Out");
  const totalAvailable =
    (showAllMonths ? 0 : monthSummary.openingBalance) + monthSummary.cashIn;
  const pct = (part: number, whole: number) =>
    whole > 0 ? (part / whole) * 100 : 0;

  const filtered = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return scopedEntries;
    return scopedEntries.filter(
      (e) =>
        e.voucherNumber.toLowerCase().includes(q) ||
        e.description.toLowerCase().includes(q) ||
        e.category.toLowerCase().includes(q) ||
        e.party.toLowerCase().includes(q) ||
        e.paymentMode.toLowerCase().includes(q),
    );
  }, [scopedEntries, query]);

  const selectedRows = filtered.filter((e) => selectedIds.has(e.id));
  const allSelected =
    filtered.length > 0 && selectedRows.length === filtered.length;
  const someSelected = selectedRows.length > 0 && !allSelected;

  function toggleAll(checked: boolean) {
    setSelectedIds(checked ? new Set(filtered.map((e) => e.id)) : new Set());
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
      `petty-cash-${showAllMonths ? "all" : month}.csv`,
      ["Voucher No.", "Date", "Type", "Description", "Party", "Mode", "Amount"],
      selectedRows.map((e) => [
        e.voucherNumber,
        e.date,
        e.type,
        e.description,
        e.party,
        e.paymentMode,
        e.amount,
      ]),
    );
    notify(
      `Exported ${selectedRows.length} entr${selectedRows.length === 1 ? "y" : "ies"}`,
    );
  }

  function handleBulkDelete() {
    const idsToDelete = new Set(selectedRows.map((e) => e.id));
    const next = entries.filter((e) => !idsToDelete.has(e.id));
    try {
      savePettyCashEntries(orgId, next);
      setEntries(next);
      setSelectedIds(new Set());
      notify(
        `Deleted ${idsToDelete.size} entr${idsToDelete.size === 1 ? "y" : "ies"}`,
      );
    } catch {
      notify("Couldn't delete entries in this browser", "error");
    }
  }

  function handleDelete(id: string) {
    const next = entries.filter((e) => e.id !== id);
    try {
      savePettyCashEntries(orgId, next);
      setEntries(next);
      setSelectedIds((prev) => {
        const copy = new Set(prev);
        copy.delete(id);
        return copy;
      });
      notify("Petty cash entry deleted");
    } catch {
      notify("Couldn't delete entry in this browser", "error");
    }
  }

  return (
    <div className="page">
      <header className="mb-5 grid grid-cols-1 items-center gap-4 lg:grid-cols-[1fr_minmax(260px,360px)_1fr]">
        <div>
          <p className="eyebrow">Finance</p>
          <h1
            className="text-[clamp(34px,4vw,44px)] leading-[1.05] font-normal tracking-[-0.01em]"
            style={{ fontFamily: "var(--font-display)" }}
          >
            Petty Cash
          </h1>
          <p className="page-sub">
            Manage opening balances, daily cash vouchers, and month-end closing
            carry-forward.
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
            placeholder="Search vouchers…"
            aria-label="Search petty cash entries"
            className="h-9 bg-card pl-8 text-sm"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2 lg:justify-end">
          <Button size="sm" asChild>
            <Link href="/petty-cash/new">
              <Plus className="size-3.5" aria-hidden="true" />
              New entry
            </Link>
          </Button>
        </div>
      </header>

      {/* Monthly Opening / Closing Balance Control */}
      <section
        className="mb-5 rounded-lg border border-border bg-card p-4 shadow-[var(--shadow-card)] sm:p-5"
        aria-label="Monthly opening and closing balance"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3.5">
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center rounded-md border border-border bg-background">
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                onClick={() => selectMonth(shiftMonth(month, -1))}
                aria-label="Previous month"
              >
                <ChevronLeft className="size-4" aria-hidden="true" />
              </Button>
              <span className="min-w-[132px] px-2 text-center text-sm font-medium text-foreground">
                {formatMonthYear(month)}
              </span>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                onClick={() => selectMonth(nextMonth)}
                aria-label="Next month"
              >
                <ChevronRight className="size-4" aria-hidden="true" />
              </Button>
            </div>
            <Button
              type="button"
              variant={showAllMonths ? "default" : "outline"}
              size="sm"
              onClick={() => setShowAllMonths((prev) => !prev)}
            >
              {showAllMonths ? "Showing all months" : "Show all months"}
            </Button>
          </div>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleCarryForward}
          >
            Carry forward to {formatMonthYear(nextMonth)}
            <ArrowRight className="size-3.5" aria-hidden="true" />
          </Button>
        </div>

        <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(280px,420px)_1fr] lg:items-end">
          <form onSubmit={handleSaveOpening} className="space-y-1.5">
            <div className="flex items-center gap-2">
              <Label htmlFor="pc-opening-balance" className="text-xs font-medium">
                Opening balance for {formatMonthYear(month)} (₹)
              </Label>
              {monthSummary.openingSource === "carried" && (
                <Badge variant="secondary" className="text-[10.5px]">
                  Carried from previous month
                </Badge>
              )}
              {monthSummary.openingSource === "manual" && (
                <Badge variant="outline" className="text-[10.5px]">
                  Set manually
                </Badge>
              )}
            </div>
            <div className="flex gap-2">
              <Input
                id="pc-opening-balance"
                type="number"
                step="0.01"
                value={openingInput}
                onChange={(e) => setOpeningInput(e.target.value)}
                placeholder="0.00"
                className="h-9 bg-background tabular-nums"
              />
              <Button type="submit" size="sm" variant="outline" className="shrink-0">
                Save opening
              </Button>
            </div>
          </form>

          <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <div className="rounded-md border border-border bg-background/60 px-3 py-2">
              <dt className="text-[11px] uppercase tracking-[0.05em] text-muted-foreground">
                Opening
              </dt>
              <dd className="mt-0.5 text-sm font-semibold text-foreground tabular-nums">
                {formatMoney(monthSummary.openingBalance)}
              </dd>
            </div>
            <div className="rounded-md border border-border bg-background/60 px-3 py-2">
              <dt className="text-[11px] uppercase tracking-[0.05em] text-muted-foreground">
                Net Change
              </dt>
              <dd className="mt-0.5 text-sm font-semibold text-foreground tabular-nums">
                {formatMoney(monthSummary.cashIn - monthSummary.cashOut)}
              </dd>
            </div>
            <div className="col-span-2 rounded-md border border-primary/25 bg-accent/40 px-3 py-2 sm:col-span-1">
              <dt className="text-[11px] uppercase tracking-[0.05em] text-muted-foreground">
                Closing Balance
              </dt>
              <dd className="mt-0.5 text-sm font-semibold text-foreground tabular-nums">
                {formatMoney(monthSummary.closingBalance)}
              </dd>
            </div>
          </dl>
        </div>
      </section>

      <Stats07
        ariaLabel="Petty cash statistics"
        items={[
          {
            name: "Opening balance",
            percent: monthSummary.openingBalance > 0 ? 100 : 0,
            value: formatMoney(monthSummary.openingBalance),
            detail:
              monthSummary.openingSource === "carried"
                ? "From prev. month"
                : monthSummary.openingSource === "manual"
                  ? "Custom opening"
                  : "Not set",
            fill: "var(--chart-1)",
          },
          {
            name: "Cash in",
            percent: pct(monthSummary.cashIn, totalAvailable),
            value: formatMoney(monthSummary.cashIn),
            detail: `${cashInRows.length} deposit${cashInRows.length === 1 ? "" : "s"}`,
            fill: "var(--chart-2)",
          },
          {
            name: "Cash out",
            percent: pct(monthSummary.cashOut, totalAvailable),
            value: formatMoney(monthSummary.cashOut),
            detail: `${cashOutRows.length} expense${cashOutRows.length === 1 ? "" : "s"}`,
            fill: "var(--chart-3)",
          },
          {
            name: "Closing balance",
            percent:
              totalAvailable > 0
                ? Math.max(0, (monthSummary.closingBalance / totalAvailable) * 100)
                : 0,
            value: formatMoney(monthSummary.closingBalance),
            detail: formatMonthYear(month),
            fill: "var(--chart-4)",
          },
        ]}
      />

      <div className="flex flex-1 flex-col overflow-hidden rounded-lg border border-border bg-card shadow-[var(--shadow-card)]">
        {filtered.length === 0 ? (
          <div className="empty-state flex-1">
            <div className="empty-icon">
              <WalletIcon className="size-5" aria-hidden="true" />
            </div>
            <h3>
              {scopedEntries.length === 0
                ? showAllMonths
                  ? "No petty cash entries yet"
                  : `No entries in ${formatMonthYear(month)}`
                : "No entries match your search"}
            </h3>
            <p>
              {scopedEntries.length === 0
                ? "Record cash deposits and daily expenses, or switch months above."
                : "Try searching by voucher number, description, category, or party."}
            </p>
            {scopedEntries.length === 0 && (
              <Button size="sm" className="mt-3" asChild>
                <Link href="/petty-cash/new">
                  <Plus className="size-3.5" aria-hidden="true" />
                  New entry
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
                        aria-label="Select all petty cash entries"
                      />
                    </th>
                    <th className="px-4 py-3 font-medium">Voucher No.</th>
                    <th className="px-4 py-3 font-medium">Date</th>
                    <th className="px-4 py-3 font-medium">Description</th>
                    <th className="px-4 py-3 font-medium">Type</th>
                    <th className="px-4 py-3 font-medium">Mode</th>
                    <th className="px-4 py-3 text-right font-medium">Amount</th>
                    <th className="px-4 py-3 text-right font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((entry) => (
                    <tr
                      key={entry.id}
                      data-state={
                        selectedIds.has(entry.id) ? "selected" : undefined
                      }
                      onClick={(event) => {
                        if (isInteractiveRowClick(event.target)) return;
                        router.push(
                          `/petty-cash/view?id=${encodeURIComponent(entry.id)}`,
                        );
                      }}
                      className="cursor-pointer border-b border-border last:border-b-0 hover:bg-muted/20 data-[state=selected]:bg-muted/35"
                    >
                      <td
                        className="w-10 py-3 pl-4"
                        onClick={(event) => event.stopPropagation()}
                      >
                        <Checkbox
                          checked={selectedIds.has(entry.id)}
                          onCheckedChange={(checked) =>
                            toggleRow(entry.id, checked === true)
                          }
                          aria-label={`Select ${entry.voucherNumber}`}
                        />
                      </td>
                      <td className="px-4 py-3 font-medium text-foreground">
                        <Link
                          href={`/petty-cash/view?id=${encodeURIComponent(entry.id)}`}
                          className="hover:text-primary hover:underline"
                        >
                          {entry.voucherNumber}
                        </Link>
                      </td>
                      <td className="px-4 py-3 tabular-nums text-muted-foreground">
                        {entry.date}
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-foreground">
                          {entry.description}
                        </div>
                        {(entry.party || entry.category) && (
                          <div className="text-xs text-muted-foreground">
                            {[entry.party, entry.category]
                              .filter(Boolean)
                              .join(" · ")}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <Badge
                          variant={
                            entry.type === "Cash In" ? "default" : "secondary"
                          }
                        >
                          {entry.type}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-muted-foreground">
                        {entry.paymentMode || "—"}
                      </td>
                      <td className="px-4 py-3 text-right font-medium tabular-nums text-foreground">
                        {entry.type === "Cash Out" ? "−" : "+"}
                        {formatMoney(getPettyCashAmount(entry))}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex justify-end gap-1">
                          <Link
                            href={`/petty-cash/view?id=${encodeURIComponent(entry.id)}`}
                            aria-label={`View ${entry.voucherNumber}`}
                            className="icon-btn size-8"
                            title="View"
                          >
                            <Eye className="size-4" aria-hidden="true" />
                          </Link>
                          <Link
                            href={`/petty-cash/new?id=${encodeURIComponent(entry.id)}`}
                            aria-label={`Edit ${entry.voucherNumber}`}
                            className="icon-btn size-8"
                            title="Edit"
                          >
                            <Pencil className="size-4" aria-hidden="true" />
                          </Link>
                          <button
                            type="button"
                            onClick={() => handleDelete(entry.id)}
                            aria-label={`Delete ${entry.voucherNumber}`}
                            className="icon-btn size-8 hover:text-destructive"
                            title="Delete"
                          >
                            <Trash2 className="size-4" aria-hidden="true" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

export default function PettyCashPage() {
  const { auth } = useAuth();
  const orgId = auth?.activeOrgId ?? auth?.organizations[0]?.id ?? 0;
  if (!auth || !orgId) return null;
  return <PettyCashListInner key={orgId} orgId={orgId} />;
}
