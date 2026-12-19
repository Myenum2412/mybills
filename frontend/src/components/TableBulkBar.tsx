"use client";

import { Download, Trash2, X } from "lucide-react";

import { Button } from "@/components/ui/button";

export function isInteractiveRowClick(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  return Boolean(
    target.closest(
      'a, button, input, select, textarea, [role="checkbox"], [role="menuitem"], [data-slot="checkbox"]',
    ),
  );
}

export function downloadTableCsv(
  filename: string,
  headers: string[],
  rows: string[][],
) {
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

export function TableBulkBar({
  count,
  onClear,
  onExport,
  onDelete,
  exportLabel = "Export CSV",
  deleteLabel = "Delete",
}: {
  count: number;
  onClear: () => void;
  onExport?: () => void;
  onDelete?: () => void;
  exportLabel?: string;
  deleteLabel?: string;
}) {
  if (count === 0) return null;
  return (
    <div
      className="no-print flex flex-wrap items-center justify-between gap-2 border-b border-border bg-muted/50 px-4 py-2 text-xs"
      role="region"
      aria-label="Bulk actions"
    >
      <span className="font-medium text-foreground tabular-nums">
        {count} selected
      </span>
      <div className="flex flex-wrap items-center gap-1.5">
        {onExport && (
          <Button type="button" variant="outline" size="xs" onClick={onExport}>
            <Download className="size-3" aria-hidden="true" />
            {exportLabel}
          </Button>
        )}
        {onDelete && (
          <Button
            type="button"
            variant="outline"
            size="xs"
            onClick={onDelete}
            className="text-destructive hover:bg-destructive/10 hover:text-destructive"
          >
            <Trash2 className="size-3" aria-hidden="true" />
            {deleteLabel}
          </Button>
        )}
        <Button type="button" variant="ghost" size="xs" onClick={onClear}>
          <X className="size-3" aria-hidden="true" />
          Clear
        </Button>
      </div>
    </div>
  );
}
