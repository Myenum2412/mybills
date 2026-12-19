"use client"

import * as React from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useCallback, type ReactNode } from "react"
import {
  columnFilteringFeature,
  columnVisibilityFeature,
  createFilteredRowModel,
  createPaginatedRowModel,
  createSortedRowModel,
  flexRender,
  rowPaginationFeature,
  rowSelectionFeature,
  rowSortingFeature,
  sortFn_datetime,
  tableFeatures,
  useTable,
  type ColumnDef,
  type ColumnFiltersState,
  type ColumnVisibilityState,
  type SortingState,
} from "@tanstack/react-table"
import {
  ArrowDown,
  ArrowUp,
  Check,
  ChevronLeft,
  ChevronRight,
  ChevronsUpDown,
  Columns,
  Download,
  Ellipsis,
  Eye,
  FileText,
  Pencil,
  Plus,
  Search,
  Trash,
  Undo2,
} from "lucide-react"

import { useApp } from "@/components/AppProvider"
import { isInteractiveRowClick } from "@/components/TableBulkBar"
import Stats07 from "@/components/stats-07"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Input } from "@/components/ui/input"
import { Separator } from "@/components/ui/separator"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { api, getErrorMessage } from "@/lib/api"
import { formatDate, formatMoney, initials, statusLabel } from "@/lib/format"
import type { Bill, BillStatus } from "@/lib/types"
import { cn } from "@/lib/utils"

const TABLE_FEATURES = tableFeatures({
  rowSortingFeature,
  columnFilteringFeature,
  rowPaginationFeature,
  rowSelectionFeature,
  columnVisibilityFeature,
  sortedRowModel: createSortedRowModel(),
  filteredRowModel: createFilteredRowModel(),
  paginatedRowModel: createPaginatedRowModel(),
  sortFns: {
    datetime: sortFn_datetime,
  },
})

const statusVariant: Record<BillStatus, "default" | "secondary" | "destructive"> = {
  paid: "default",
  pending: "secondary",
  overdue: "destructive",
}

const sortButton =
  "-mx-1.5 inline-flex h-7 items-center gap-1 rounded-md px-1.5 text-xs font-medium tracking-wide text-muted-foreground uppercase transition-colors outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50"

function ariaSort(sorted: false | "asc" | "desc") {
  if (sorted === "asc") return "ascending"
  if (sorted === "desc") return "descending"
  return "none"
}

const COLUMN_LABELS: Record<string, string> = {
  title: "Invoice",
  status: "Status",
  category: "Category",
  dueDate: "Due date",
  amount: "Amount",
}

function SortIcon({ sorted }: { sorted: false | "asc" | "desc" }) {
  if (sorted === "asc") return <ArrowUp className="size-3.5" aria-hidden="true" />
  if (sorted === "desc") return <ArrowDown className="size-3.5" aria-hidden="true" />
  return (
    <ChevronsUpDown
      className="size-3.5 text-muted-foreground/60"
      aria-hidden="true"
    />
  )
}

function count(value: number, singular: string) {
  return `${value.toLocaleString("en-US")} ${value === 1 ? singular : singular + "s"}`
}

function exportCsv(rows: Bill[]) {
  const header = ["Invoice", "Vendor", "Category", "Due Date", "Amount", "Status"]
  const escape = (value: string) => `"${value.replaceAll('"', '""')}"`
  const lines = [
    header.join(","),
    ...rows.map((row) =>
      [
        escape(row.title),
        escape(row.vendor || ""),
        escape(row.category),
        escape(row.dueDate),
        row.amount.toFixed(2),
        escape(statusLabel(row.status)),
      ].join(",")
    ),
  ]
  const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" })
  const url = URL.createObjectURL(blob)
  const link = document.createElement("a")
  link.href = url
  link.download = "invoices.csv"
  document.body.appendChild(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(url)
}

export default function TableBlock() {
  const router = useRouter()
  const { version, setPaid, notify, refresh } =
    useApp()

  const [sorting, setSorting] = React.useState<SortingState>([
    { id: "dueDate", desc: false },
  ])
  const [columnFilters, setColumnFilters] = React.useState<ColumnFiltersState>(
    []
  )
  const [columnVisibility, setColumnVisibility] =
    React.useState<ColumnVisibilityState>({})
  const [rowSelection, setRowSelection] = React.useState({})
  const [data, setData] = React.useState<Bill[]>([])
  const [loadedVersion, setLoadedVersion] = React.useState<number | null>(null)
  const [error, setError] = React.useState<string | null>(null)
  const [bulkBusy, setBulkBusy] = React.useState(false)

  React.useEffect(() => {
    let cancelled = false
    api
      .listBills({ status: "all", sort: "dueDate", order: "asc" })
      .then((res) => {
        if (!cancelled) {
          setData(res.bills)
          setError(null)
          setLoadedVersion(version)
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(getErrorMessage(err))
          setLoadedVersion(version)
        }
      })
    return () => {
      cancelled = true
    }
  }, [version])

  const loading = loadedVersion !== version

  const handleDeleteOne = useCallback(
    async (bill: Bill) => {
      try {
        await api.deleteBill(bill.id)
        refresh()
        notify(`"${bill.title}" deleted`)
      } catch (err) {
        notify(getErrorMessage(err), "error")
      }
    },
    [notify, refresh]
  )

  const columns = React.useMemo<ColumnDef<typeof TABLE_FEATURES, Bill>[]>(
    () => [
      {
        id: "select",
        enableSorting: false,
        enableHiding: false,
        header: ({ table }) => {
          const allSelected = table.getIsAllPageRowsSelected()
          const someSelected = table.getIsSomePageRowsSelected()
          return (
            <Checkbox
              checked={
                allSelected ? true : someSelected ? "indeterminate" : false
              }
              onCheckedChange={(checked) =>
                table.toggleAllPageRowsSelected(checked === true)
              }
              aria-label="Select all invoices on this page"
            />
          )
        },
        cell: ({ row }) => (
          <Checkbox
            checked={row.getIsSelected()}
            onCheckedChange={(checked) => row.toggleSelected(checked === true)}
            aria-label={`Select ${row.original.title}`}
          />
        ),
      },
      {
        accessorKey: "title",
        header: ({ column }) => (
          <button
            type="button"
            onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}
            className={sortButton}
          >
            Invoice
            <SortIcon sorted={column.getIsSorted()} />
          </button>
        ),
        filterFn: (row, _id, value: string) => {
          const q = value.toLowerCase()
          return (
            row.original.title.toLowerCase().includes(q) ||
            row.original.vendor.toLowerCase().includes(q) ||
            row.original.category.toLowerCase().includes(q)
          )
        },
        cell: ({ row }) => {
          const invoice = row.original
          return (
            <div className="flex min-w-0 items-center gap-3">
              <Avatar size="sm" className="shrink-0 border border-border">
                <AvatarFallback className="bg-[var(--surface-2)] text-[11px] font-semibold text-foreground">
                  {initials(invoice.vendor || invoice.title)}
                </AvatarFallback>
              </Avatar>
              <div className="min-w-0">
                <Link
                  href={`/invoices/${invoice.id}`}
                  className="block truncate text-sm leading-tight font-medium text-foreground hover:text-primary hover:underline"
                >
                  {invoice.title}
                </Link>
                <p className="truncate text-xs text-muted-foreground">
                  {invoice.vendor || invoice.category}
                </p>
              </div>
            </div>
          )
        },
      },
      {
        accessorKey: "status",
        enableSorting: false,
        header: () => (
          <span className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
            Status
          </span>
        ),
        cell: ({ row }) => (
          <Badge variant={statusVariant[row.original.status]} className="text-xs">
            {statusLabel(row.original.status)}
          </Badge>
        ),
      },
      {
        accessorKey: "category",
        header: ({ column }) => (
          <button
            type="button"
            onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}
            className={sortButton}
          >
            Category
            <SortIcon sorted={column.getIsSorted()} />
          </button>
        ),
        cell: ({ row }) => (
          <span className="text-sm text-muted-foreground">
            {row.original.category}
          </span>
        ),
      },
      {
        accessorKey: "dueDate",
        sortFn: "datetime",
        header: ({ column }) => (
          <button
            type="button"
            onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}
            className={cn(sortButton, "ml-auto")}
          >
            Due date
            <SortIcon sorted={column.getIsSorted()} />
          </button>
        ),
        cell: ({ row }) => (
          <span className="block text-right text-xs text-muted-foreground tabular-nums">
            {formatDate(row.original.dueDate)}
          </span>
        ),
      },
      {
        accessorKey: "amount",
        header: ({ column }) => (
          <button
            type="button"
            onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}
            className={cn(sortButton, "ml-auto")}
          >
            Amount
            <SortIcon sorted={column.getIsSorted()} />
          </button>
        ),
        cell: ({ row }) => (
          <span className="block text-right text-sm font-medium text-foreground tabular-nums">
            {formatMoney(row.original.amount)}
          </span>
        ),
      },
      {
        id: "actions",
        enableSorting: false,
        enableHiding: false,
        header: () => <span className="sr-only">Actions</span>,
        cell: ({ row }) => {
          const invoice = row.original
          return (
            <div className="flex justify-end">
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`Actions for ${invoice.title}`}
                  >
                    <Ellipsis className="size-4" aria-hidden="true" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-44">
                  <DropdownMenuItem asChild>
                    <Link href={`/invoices/${invoice.id}`}>
                      <Eye aria-hidden="true" />
                      View
                    </Link>
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onSelect={() => void setPaid(invoice, invoice.status !== "paid")}
                  >
                    {invoice.status === "paid" ? (
                      <>
                        <Undo2 aria-hidden="true" />
                        Mark unpaid
                      </>
                    ) : (
                      <>
                        <Check aria-hidden="true" />
                        Mark paid
                      </>
                    )}
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onSelect={() => router.push(`/invoices/new?id=${invoice.id}`)}
                  >
                    <Pencil aria-hidden="true" />
                    Edit
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    variant="destructive"
                    onSelect={() => void handleDeleteOne(invoice)}
                  >
                    <Trash aria-hidden="true" />
                    Delete
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          )
        },
      },
    ],
    [handleDeleteOne, router, setPaid]
  )

  const table = useTable({
    features: TABLE_FEATURES,
    data,
    columns,
    getRowId: (row) => String(row.id),
    state: { sorting, columnFilters, columnVisibility, rowSelection },
    onSortingChange: setSorting,
    onColumnFiltersChange: setColumnFilters,
    onColumnVisibilityChange: setColumnVisibility,
    onRowSelectionChange: setRowSelection,
    initialState: { pagination: { pageIndex: 0, pageSize: 8 } },
  })

  const searchFilter =
    (table.getColumn("title")?.getFilterValue() as string) ?? ""
  const selectedRows = table.getFilteredSelectedRowModel().rows
  const selectedCount = selectedRows.length
  const totalCount = table.getFilteredRowModel().rows.length
  const pageCount = table.getPageCount()

  async function handleBulkMarkPaid() {
    if (bulkBusy || selectedCount === 0) return
    setBulkBusy(true)
    try {
      await Promise.all(
        selectedRows
          .filter((row) => row.original.status !== "paid")
          .map((row) => api.updateBill(row.original.id, { paid: true }))
      )
      table.resetRowSelection()
      refresh()
      notify(`Marked ${count(selectedCount, "invoice")} as paid`)
    } catch (err) {
      notify(getErrorMessage(err), "error")
    } finally {
      setBulkBusy(false)
    }
  }

  async function handleBulkRemove() {
    if (bulkBusy || selectedCount === 0) return
    setBulkBusy(true)
    try {
      await Promise.all(
        selectedRows.map((row) => api.deleteBill(row.original.id))
      )
      table.resetRowSelection()
      refresh()
      notify(`Deleted ${count(selectedCount, "invoice")}`)
    } catch (err) {
      notify(getErrorMessage(err), "error")
    } finally {
      setBulkBusy(false)
    }
  }

  const totalAmount = data.reduce((sum, item) => sum + item.amount, 0)
  const paidRows = data.filter((item) => item.status === "paid")
  const pendingRows = data.filter((item) => item.status === "pending")
  const overdueRows = data.filter((item) => item.status === "overdue")
  const paidAmount = paidRows.reduce((sum, item) => sum + item.amount, 0)
  const pendingAmount = pendingRows.reduce((sum, item) => sum + item.amount, 0)
  const overdueAmount = overdueRows.reduce((sum, item) => sum + item.amount, 0)
  const ratio = (part: number) => (data.length > 0 ? (part / data.length) * 100 : 0)

  return (
    <section className="flex w-full flex-1 flex-col text-foreground">
      <div className="mb-6 grid grid-cols-1 items-center gap-4 lg:grid-cols-[1fr_minmax(260px,360px)_1fr]">
        <div className="flex items-center gap-3">
          <div className="flex size-10 items-center justify-center rounded-xl border border-border bg-card text-[var(--green-700)] shadow-xs">
            <FileText className="size-5" aria-hidden="true" />
          </div>
          <div>
            <h1
              className="text-3xl leading-none font-normal tracking-tight text-foreground"
              style={{ fontFamily: "var(--font-display)" }}
            >
              Invoice
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              {count(data.length, "invoice")} · {formatMoney(totalAmount)} total
            </p>
          </div>
        </div>

        <div className="relative mx-auto w-full max-w-sm">
          <Search
            className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            type="search"
            value={searchFilter}
            onChange={(event) =>
              table.getColumn("title")?.setFilterValue(event.target.value)
            }
            placeholder="Search invoices…"
            className="h-9 w-full bg-card pl-8 text-sm"
            aria-label="Search invoices by title, vendor, or category"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2 lg:justify-end">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="sm" className="bg-card">
                <Columns className="size-3.5" aria-hidden="true" />
                View
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-40">
              <DropdownMenuGroup>
                <DropdownMenuLabel>Toggle Columns</DropdownMenuLabel>
                <DropdownMenuSeparator />
                {table
                  .getAllColumns()
                  .filter((column) => column.getCanHide())
                  .map((column) => (
                    <DropdownMenuCheckboxItem
                      key={column.id}
                      checked={column.getIsVisible()}
                      onCheckedChange={(checked) =>
                        column.toggleVisibility(checked === true)
                      }
                      onSelect={(event) => event.preventDefault()}
                    >
                      {COLUMN_LABELS[column.id] ?? column.id}
                    </DropdownMenuCheckboxItem>
                  ))}
              </DropdownMenuGroup>
            </DropdownMenuContent>
          </DropdownMenu>

          <Button size="sm" asChild>
            <Link href="/invoices/new">
              <Plus className="size-3.5" aria-hidden="true" />
              New invoice
            </Link>
          </Button>
        </div>
      </div>

      <Stats07
        ariaLabel="Invoice statistics"
        items={[
          {
            name: "Total invoices",
            percent: data.length > 0 ? 100 : 0,
            value: formatMoney(totalAmount),
            detail: count(data.length, "invoice"),
            fill: "var(--chart-1)",
          },
          {
            name: "Paid",
            percent: ratio(paidRows.length),
            value: formatMoney(paidAmount),
            detail: `${paidRows.length} paid`,
            fill: "var(--chart-2)",
          },
          {
            name: "Pending",
            percent: ratio(pendingRows.length),
            value: formatMoney(pendingAmount),
            detail: `${pendingRows.length} pending`,
            fill: "var(--chart-3)",
          },
          {
            name: "Overdue",
            percent: ratio(overdueRows.length),
            value: formatMoney(overdueAmount),
            detail: `${overdueRows.length} overdue`,
            fill: "var(--destructive)",
          },
        ]}
      />

      {error && (
        <div className="inline-error mb-4" role="alert">
          <span>{error}</span>
          <button type="button" className="text-link" onClick={refresh}>
            Retry
          </button>
        </div>
      )}

      <p role="status" className="sr-only">
        {selectedCount > 0 ? `${count(selectedCount, "invoice")} selected` : ""}
      </p>

      <div className="flex flex-1 flex-col overflow-hidden rounded-xl border border-border bg-card shadow-[var(--shadow-card)]">
        <ScrollCue label="Invoices table">
          <Table>
            <TableHeader>
              {table.getHeaderGroups().map((headerGroup) => (
                <TableRow
                  key={headerGroup.id}
                  className="border-b border-border bg-muted/40 hover:bg-muted/40"
                >
                  {headerGroup.headers.map((header) => (
                    <TableHead
                      key={header.id}
                      aria-sort={
                        header.column.getCanSort()
                          ? ariaSort(header.column.getIsSorted())
                          : undefined
                      }
                      className={cn(
                        "h-10",
                        header.column.id === "select" && "relative w-10 pl-4",
                        header.column.id === "title" && "pl-2",
                        (header.column.id === "dueDate" ||
                          header.column.id === "amount") &&
                          "text-right",
                        header.column.id === "actions" && "w-12 pr-4",
                        selectedCount > 0 &&
                          header.column.id !== "select" &&
                          "[&>*]:invisible"
                      )}
                    >
                      {header.isPlaceholder
                        ? null
                        : flexRender(
                            header.column.columnDef.header,
                            header.getContext()
                          )}
                      {header.column.id === "select" && selectedCount > 0 && (
                        <BulkActions
                          selectedCount={selectedCount}
                          busy={bulkBusy}
                          onClear={() => table.resetRowSelection()}
                          onExport={() => {
                            exportCsv(selectedRows.map((r) => r.original))
                            notify(`Exported ${count(selectedCount, "invoice")}`)
                          }}
                          onMarkPaid={() => void handleBulkMarkPaid()}
                          onRemove={() => void handleBulkRemove()}
                        />
                      )}
                    </TableHead>
                  ))}
                </TableRow>
              ))}
            </TableHeader>
            <TableBody>
              {loading && data.length === 0 ? (
                <TableRow className="hover:bg-transparent">
                  <TableCell
                    colSpan={columns.length}
                    className="h-28 text-center text-sm text-muted-foreground"
                  >
                    Loading invoices…
                  </TableCell>
                </TableRow>
              ) : table.getRowModel().rows.length ? (
                table.getRowModel().rows.map((row) => (
                  <TableRow
                    key={row.id}
                    data-state={row.getIsSelected() ? "selected" : undefined}
                    onClick={(event) => {
                      if (isInteractiveRowClick(event.target)) return
                      router.push(`/invoices/${row.original.id}`)
                    }}
                    className="cursor-pointer border-b border-border transition-colors duration-100 last:border-b-0 hover:bg-muted/30"
                  >
                    {row.getVisibleCells().map((cell) => (
                      <TableCell
                        key={cell.id}
                        onClick={
                          cell.column.id === "select" ||
                          cell.column.id === "actions"
                            ? (event) => event.stopPropagation()
                            : undefined
                        }
                        className={cn(
                          "py-3",
                          cell.column.id === "select" && "pl-4",
                          cell.column.id === "title" && "pl-2",
                          cell.column.id === "actions" && "pr-4"
                        )}
                      >
                        {flexRender(
                          cell.column.columnDef.cell,
                          cell.getContext()
                        )}
                      </TableCell>
                    ))}
                  </TableRow>
                ))
              ) : (
                <TableRow className="hover:bg-transparent">
                  <TableCell
                    colSpan={columns.length}
                    className="h-28 text-center text-sm text-muted-foreground"
                  >
                    {searchFilter
                      ? "No invoices match your search."
                      : "No invoices yet. Click New invoice to add your first one."}
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </ScrollCue>

        <div className="mt-auto flex items-center justify-between gap-4 border-t border-border bg-muted/20 px-4 py-2.5">
          <p className="text-xs text-muted-foreground">
            <span className="font-medium text-foreground tabular-nums">
              {totalCount}
            </span>{" "}
            {totalCount === 1 ? "Result" : "Results"}
          </p>
          <div className="flex items-center gap-1.5">
            <Button
              variant="outline"
              size="icon"
              className="size-7 bg-card"
              onClick={() => table.previousPage()}
              disabled={!table.getCanPreviousPage()}
              aria-label="Previous page"
            >
              <ChevronLeft className="size-3.5" aria-hidden="true" />
            </Button>
            <span className="px-1 text-xs text-muted-foreground tabular-nums">
              Page {table.state.pagination.pageIndex + 1} of{" "}
              {Math.max(pageCount, 1)}
            </span>
            <Button
              variant="outline"
              size="icon"
              className="size-7 bg-card"
              onClick={() => table.nextPage()}
              disabled={!table.getCanNextPage()}
              aria-label="Next page"
            >
              <ChevronRight className="size-3.5" aria-hidden="true" />
            </Button>
          </div>
        </div>
      </div>
    </section>
  )
}

function ScrollCue({
  children,
  label,
}: {
  children: ReactNode
  label: string
}) {
  const connect = useCallback(
    (host: HTMLDivElement | null) => {
      const child = host?.firstElementChild
      if (!(child instanceof HTMLElement)) return
      const scroller: HTMLElement = child

      scroller.setAttribute("role", "region")
      scroller.setAttribute("aria-label", label)
      scroller.setAttribute("data-scroll-cue", "")

      function update() {
        const { direction, overflowX } = getComputedStyle(scroller)
        const range =
          overflowX === "auto" || overflowX === "scroll"
            ? scroller.scrollWidth - scroller.clientWidth
            : 0
        const rtl = direction === "rtl"
        const offset = rtl ? range + scroller.scrollLeft : scroller.scrollLeft
        scroller.tabIndex = range > 1 ? 0 : -1
        const left = range > 1 && offset > 1
        const right = range > 1 && offset < range - 1

        scroller.toggleAttribute("data-scroll-left", left)
        scroller.toggleAttribute("data-scroll-right", right)
      }

      const resize = new ResizeObserver(update)
      function observeContent() {
        resize.disconnect()
        resize.observe(scroller)
        for (const child of scroller.children) resize.observe(child)
        update()
      }

      const content = new MutationObserver(observeContent)
      content.observe(scroller, { childList: true })
      observeContent()
      scroller.addEventListener("scroll", update, { passive: true })
      return () => {
        content.disconnect()
        resize.disconnect()
        scroller.removeEventListener("scroll", update)
      }
    },
    [label]
  )

  return (
    <div
      ref={connect}
      className="min-w-0 has-[>[data-scroll-cue]:focus-visible]:outline-2 has-[>[data-scroll-cue]:focus-visible]:-outline-offset-2 has-[>[data-scroll-cue]:focus-visible]:outline-ring [&>[data-scroll-left]]:[--scroll-fade-left:24px] [&>[data-scroll-right]]:[--scroll-fade-right:24px] [&>:is([data-scroll-left],[data-scroll-right]):not(:has(:focus-visible))]:[mask-image:linear-gradient(to_right,transparent,black_var(--scroll-fade-left,0px),black_calc(100%_-_var(--scroll-fade-right,0px)),transparent)]"
    >
      {children}
    </div>
  )
}

function BulkActions({
  selectedCount,
  busy,
  onClear,
  onExport,
  onMarkPaid,
  onRemove,
}: {
  selectedCount: number
  busy: boolean
  onClear: () => void
  onExport: () => void
  onMarkPaid: () => void
  onRemove: () => void
}) {
  return (
    <div className="absolute top-1/2 left-full flex h-6 -translate-y-1/2 items-center gap-1 pl-1 whitespace-nowrap">
      <span className="pr-1 text-xs font-medium text-foreground tabular-nums">
        {selectedCount} Selected
      </span>
      <Separator orientation="vertical" className="mx-1" />
      <Button variant="ghost" size="xs" onClick={onExport} disabled={busy}>
        <Download aria-hidden="true" />
        <span className="sr-only sm:not-sr-only">Export</span>
      </Button>
      <Button variant="ghost" size="xs" onClick={onMarkPaid} disabled={busy}>
        <Check aria-hidden="true" />
        <span className="sr-only sm:not-sr-only">Mark paid</span>
      </Button>
      <Button
        variant="ghost"
        size="xs"
        className="text-destructive hover:bg-destructive/10 hover:text-destructive"
        onClick={onRemove}
        disabled={busy}
      >
        <Trash aria-hidden="true" />
        <span className="sr-only sm:not-sr-only">Delete</span>
      </Button>
      <Separator orientation="vertical" className="mx-1" />
      <Button
        variant="ghost"
        size="xs"
        className="text-muted-foreground hover:text-foreground"
        onClick={onClear}
        disabled={busy}
      >
        Clear
      </Button>
    </div>
  )
}
