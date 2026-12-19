"use client";

import * as React from "react";
import Link from "next/link";
import { Pencil, Plus, Search, Trash2, WalletIcon } from "lucide-react";

import { useApp } from "@/components/AppProvider";
import { useAuth } from "@/components/AuthProvider";
import { downloadTableCsv, TableBulkBar } from "@/components/TableBulkBar";
import Stats07 from "@/components/stats-07";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { formatMoney } from "@/lib/format";
import {
  getPettyCashAmount,
  loadPettyCashEntries,
  savePettyCashEntries,
  type PettyCashEntry,
} from "@/lib/petty-cash";

function PettyCashListInner({ orgId }: { orgId: number }) {
  const { notify } = useApp();
  const [entries, setEntries] = React.useState<PettyCashEntry[]>(() =>
    loadPettyCashEntries(orgId),
  );
  const [query, setQuery] = React.useState("");
  const [selectedIds, setSelectedIds] = React.useState<Set<string>>(
    () => new Set(),
  );

  const cashInRows = entries.filter((e) => e.type === "Cash In");
  const cashOutRows = entries.filter((e) => e.type === "Cash Out");
  const cashIn = cashInRows.reduce((s, e) => s + getPettyCashAmount(e), 0);
  const cashOut = cashOutRows.reduce((s, e) => s + getPettyCashAmount(e), 0);
  const balance = cashIn - cashOut;
  const totalFlow = cashIn + cashOut;
  const pct = (part: number, whole: number) =>
    whole > 0 ? (part / whole) * 100 : 0;

  const filtered = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return entries;
    return entries.filter(
      (e) =>
        e.voucherNumber.toLowerCase().includes(q) ||
        e.description.toLowerCase().includes(q) ||
        e.category.toLowerCase().includes(q) ||
        e.party.toLowerCase().includes(q) ||
        e.paymentMode.toLowerCase().includes(q),
    );
  }, [entries, query]);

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
      "petty-cash-selected.csv",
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
      <header className="mb-6 grid grid-cols-1 items-center gap-4 lg:grid-cols-[1fr_minmax(260px,360px)_1fr]">
        <div>
          <p className="eyebrow">Finance</p>
          <h1
            className="text-[clamp(34px,4vw,44px)] leading-[1.05] font-normal tracking-[-0.01em]"
            style={{ fontFamily: "var(--font-display)" }}
          >
            Petty Cash
          </h1>
          <p className="page-sub">
            Track small daily cash inflows, expenses, and on-hand balance.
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

        <div className="flex items-center gap-2 lg:justify-end">
          <Button size="sm" asChild>
            <Link href="/petty-cash/new">
              <Plus className="size-3.5" aria-hidden="true" />
              New entry
            </Link>
          </Button>
        </div>
      </header>

      <Stats07
        ariaLabel="Petty cash statistics"
        items={[
          {
            name: "Current balance",
            percent: cashIn > 0 ? Math.max(0, (balance / cashIn) * 100) : 0,
            value: formatMoney(balance),
            detail: "On hand",
            fill: "var(--chart-1)",
          },
          {
            name: "Cash in",
            percent: pct(cashIn, totalFlow),
            value: formatMoney(cashIn),
            detail: `${cashInRows.length} deposit${cashInRows.length === 1 ? "" : "s"}`,
            fill: "var(--chart-2)",
          },
          {
            name: "Cash out",
            percent: pct(cashOut, totalFlow),
            value: formatMoney(cashOut),
            detail: `${cashOutRows.length} expense${cashOutRows.length === 1 ? "" : "s"}`,
            fill: "var(--chart-3)",
          },
          {
            name: "Entries",
            percent: entries.length > 0 ? 100 : 0,
            value: String(entries.length),
            detail:
              entries.length === 1
                ? "1 voucher"
                : `${entries.length} vouchers`,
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
              {entries.length === 0
                ? "No petty cash entries yet"
                : "No entries match your search"}
            </h3>
            <p>
              {entries.length === 0
                ? "Record cash deposits and daily expenses to track your live on-hand balance."
                : "Try searching by voucher number, description, category, or party."}
            </p>
            {entries.length === 0 && (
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
                    data-state={selectedIds.has(entry.id) ? "selected" : undefined}
                    className="border-b border-border last:border-b-0 hover:bg-muted/20 data-[state=selected]:bg-muted/35"
                  >
                    <td className="w-10 py-3 pl-4">
                      <Checkbox
                        checked={selectedIds.has(entry.id)}
                        onCheckedChange={(checked) =>
                          toggleRow(entry.id, checked === true)
                        }
                        aria-label={`Select ${entry.voucherNumber}`}
                      />
                    </td>
                    <td className="px-4 py-3 font-medium text-foreground">
                      {entry.voucherNumber}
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
