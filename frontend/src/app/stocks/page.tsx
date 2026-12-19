"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Eye, PackageIcon, Pencil, Plus, Search, Trash2 } from "lucide-react";

import { useApp } from "@/components/AppProvider";
import { useAuth } from "@/components/AuthProvider";
import {
  downloadTableCsv,
  isInteractiveRowClick,
  TableBulkBar,
} from "@/components/TableBulkBar";
import Stats07 from "@/components/stats-07";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { formatMoney, initials } from "@/lib/format";
import {
  getStockStatus,
  getStockValue,
  loadStockItems,
  saveStockItems,
  type StockItemData,
  type StockStatus,
} from "@/lib/stocks";

const statusVariant: Record<StockStatus, "default" | "secondary" | "destructive"> = {
  "In stock": "default",
  "Low stock": "secondary",
  "Out of stock": "destructive",
};

function StocksListInner({ orgId }: { orgId: number }) {
  const router = useRouter();
  const { notify } = useApp();
  const [items, setItems] = React.useState<StockItemData[]>(() =>
    loadStockItems(orgId),
  );
  const [query, setQuery] = React.useState("");
  const [selectedIds, setSelectedIds] = React.useState<Set<string>>(
    () => new Set(),
  );

  const inStockCount = items.filter((i) => getStockStatus(i) === "In stock").length;
  const lowStockCount = items.filter((i) => getStockStatus(i) === "Low stock").length;
  const outCount = items.filter((i) => getStockStatus(i) === "Out of stock").length;
  const pct = (part: number) => (items.length > 0 ? (part / items.length) * 100 : 0);

  const filtered = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (i) =>
        i.itemName.toLowerCase().includes(q) ||
        i.sku.toLowerCase().includes(q) ||
        i.category.toLowerCase().includes(q) ||
        i.brand.toLowerCase().includes(q) ||
        i.location.toLowerCase().includes(q),
    );
  }, [items, query]);

  const selectedRows = filtered.filter((i) => selectedIds.has(i.id));
  const allSelected =
    filtered.length > 0 && selectedRows.length === filtered.length;
  const someSelected = selectedRows.length > 0 && !allSelected;

  function toggleAll(checked: boolean) {
    setSelectedIds(checked ? new Set(filtered.map((i) => i.id)) : new Set());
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
      "stocks-selected.csv",
      ["Item", "SKU", "Category", "Qty", "Unit", "Purchase Rate", "Value", "Status"],
      selectedRows.map((i) => [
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
    notify(
      `Exported ${selectedRows.length} item${selectedRows.length === 1 ? "" : "s"}`,
    );
  }

  function handleBulkDelete() {
    const idsToDelete = new Set(selectedRows.map((i) => i.id));
    const next = items.filter((i) => !idsToDelete.has(i.id));
    try {
      saveStockItems(orgId, next);
      setItems(next);
      setSelectedIds(new Set());
      notify(
        `Deleted ${idsToDelete.size} item${idsToDelete.size === 1 ? "" : "s"}`,
      );
    } catch {
      notify("Couldn't delete stock items in this browser", "error");
    }
  }

  function handleDelete(id: string) {
    const next = items.filter((i) => i.id !== id);
    try {
      saveStockItems(orgId, next);
      setItems(next);
      setSelectedIds((prev) => {
        const copy = new Set(prev);
        copy.delete(id);
        return copy;
      });
      notify("Stock item deleted");
    } catch {
      notify("Couldn't delete stock item in this browser", "error");
    }
  }

  return (
    <div className="page">
      <header className="mb-6 grid grid-cols-1 items-center gap-4 lg:grid-cols-[1fr_minmax(260px,360px)_1fr]">
        <div>
          <p className="eyebrow">Inventory</p>
          <h1
            className="text-[clamp(34px,4vw,44px)] leading-[1.05] font-normal tracking-[-0.01em]"
            style={{ fontFamily: "var(--font-display)" }}
          >
            Stocks
          </h1>
          <p className="page-sub">
            Monitor product quantities, low-stock alerts, and inventory value.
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
            placeholder="Search stocks…"
            aria-label="Search stocks"
            className="h-9 bg-card pl-8 text-sm"
          />
        </div>

        <div className="flex items-center gap-2 lg:justify-end">
          <Button size="sm" asChild>
            <Link href="/stocks/new">
              <Plus className="size-3.5" aria-hidden="true" />
              New item
            </Link>
          </Button>
        </div>
      </header>

      <Stats07
        ariaLabel="Stock statistics"
        items={[
          {
            name: "Total items",
            percent: items.length > 0 ? 100 : 0,
            value: String(items.length),
            detail: items.length === 1 ? "1 SKU" : `${items.length} SKUs`,
            fill: "var(--chart-1)",
          },
          {
            name: "In stock",
            percent: pct(inStockCount),
            value: String(inStockCount),
            detail: "Available now",
            fill: "var(--chart-2)",
          },
          {
            name: "Low stock",
            percent: pct(lowStockCount),
            value: String(lowStockCount),
            detail: "Reorder soon",
            fill: "var(--chart-3)",
          },
          {
            name: "Out of stock",
            percent: pct(outCount),
            value: String(outCount),
            detail: outCount > 0 ? "Needs restock" : "Nothing depleted",
            fill: "var(--destructive)",
          },
        ]}
      />

      <div className="flex flex-1 flex-col overflow-hidden rounded-lg border border-border bg-card shadow-[var(--shadow-card)]">
        {filtered.length === 0 ? (
          <div className="empty-state flex-1">
            <div className="empty-icon">
              <PackageIcon className="size-5" aria-hidden="true" />
            </div>
            <h3>
              {items.length === 0
                ? "No stock items yet"
                : "No stock items match your search"}
            </h3>
            <p>
              {items.length === 0
                ? "Add inventory items with quantities, reorder levels, and purchase/selling rates."
                : "Try searching by item name, SKU, category, brand, or location."}
            </p>
            {items.length === 0 && (
              <Button size="sm" className="mt-3" asChild>
                <Link href="/stocks/new">
                  <Plus className="size-3.5" aria-hidden="true" />
                  New item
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
                        aria-label="Select all stock items"
                      />
                    </th>
                    <th className="w-24 px-3 py-3 font-medium">Product Image</th>
                    <th className="px-4 py-3 font-medium">Item</th>
                  <th className="px-4 py-3 font-medium">SKU</th>
                  <th className="px-4 py-3 font-medium">Category</th>
                  <th className="px-4 py-3 text-right font-medium">Quantity</th>
                  <th className="px-4 py-3 text-right font-medium">Value</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((item) => {
                  const status = getStockStatus(item);
                  return (
                    <tr
                      key={item.id}
                      data-state={selectedIds.has(item.id) ? "selected" : undefined}
                      onClick={(event) => {
                        if (isInteractiveRowClick(event.target)) return;
                        router.push(
                          `/stocks/view?id=${encodeURIComponent(item.id)}`,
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
                          aria-label={`Select ${item.itemName}`}
                        />
                      </td>
                      <td className="w-16 px-3 py-3">
                        <Avatar className="size-10 shrink-0 rounded-lg border border-border after:hidden">
                          {item.imageDataUrl ? (
                            <AvatarImage
                              src={item.imageDataUrl}
                              alt={item.itemName}
                              className="rounded-lg object-cover"
                            />
                          ) : null}
                          <AvatarFallback className="rounded-lg bg-[var(--surface-2)] text-xs font-semibold text-foreground">
                            {initials(item.itemName || "ST")}
                          </AvatarFallback>
                        </Avatar>
                      </td>
                      <td className="px-4 py-3">
                        <div className="min-w-0">
                          <Link
                            href={`/stocks/view?id=${encodeURIComponent(item.id)}`}
                            className="block truncate font-medium text-foreground hover:text-primary hover:underline"
                          >
                            {item.itemName}
                          </Link>
                          {item.brand && (
                            <div className="truncate text-xs text-muted-foreground">
                              {item.brand}
                            </div>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-muted-foreground">
                        {item.sku || "—"}
                      </td>
                      <td className="px-4 py-3 text-muted-foreground">
                        {item.category || "—"}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums text-foreground">
                        {item.quantity || "0"} {item.unit}
                      </td>
                      <td className="px-4 py-3 text-right font-medium tabular-nums text-foreground">
                        {formatMoney(getStockValue(item))}
                      </td>
                      <td className="px-4 py-3">
                        <Badge variant={statusVariant[status]}>{status}</Badge>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex justify-end gap-1">
                          <Link
                            href={`/stocks/view?id=${encodeURIComponent(item.id)}`}
                            aria-label={`View ${item.itemName}`}
                            className="icon-btn size-8"
                            title="View"
                          >
                            <Eye className="size-4" aria-hidden="true" />
                          </Link>
                          <Link
                            href={`/stocks/new?id=${encodeURIComponent(item.id)}`}
                            aria-label={`Edit ${item.itemName}`}
                            className="icon-btn size-8"
                            title="Edit"
                          >
                            <Pencil className="size-4" aria-hidden="true" />
                          </Link>
                          <button
                            type="button"
                            onClick={() => handleDelete(item.id)}
                            aria-label={`Delete ${item.itemName}`}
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

export default function StocksPage() {
  const { auth } = useAuth();
  const orgId = auth?.activeOrgId ?? auth?.organizations[0]?.id ?? 0;
  if (!auth || !orgId) return null;
  return <StocksListInner key={orgId} orgId={orgId} />;
}
