"use client";

import * as React from "react";
import Link from "next/link";
import {
  Download,
  Printer,
  TrendingUpIcon,
  ArrowUpRightIcon,
  CheckCircle2Icon,
  AlertTriangleIcon,
} from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { useApp } from "@/components/AppProvider";
import { useAuth } from "@/components/AuthProvider";
import { downloadTableCsv } from "@/components/TableBulkBar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { loadCustomers } from "@/lib/customers";
import { formatMoney, formatMoneyCompact } from "@/lib/format";
import { getPettyCashAmount, loadPettyCashEntries } from "@/lib/petty-cash";
import { calculateQuotationTotals, loadQuotations } from "@/lib/quotation";
import { getStockStatus, getStockValue, loadStockItems } from "@/lib/stocks";
import type { Bill, Summary } from "@/lib/types";

const CHART_COLORS = [
  "#167a55",
  "#2f6fa8",
  "#b7791f",
  "#d1653f",
  "#0f8a8a",
  "#7c5cbf",
];

function moneyTooltip(value: unknown): string {
  return formatMoney(Number(value ?? 0));
}

function ReportsChartsInner({ orgId }: { orgId: number }) {
  const { notify, version } = useApp();
  const [invoices, setInvoices] = React.useState<Bill[]>([]);
  const [summary, setSummary] = React.useState<Summary | null>(null);

  React.useEffect(() => {
    let cancelled = false;
    Promise.all([
      api.listBills({ status: "all", sort: "dueDate", order: "desc" }),
      api.summary(),
    ])
      .then(([billsRes, summaryRes]) => {
        if (!cancelled) {
          setInvoices(billsRes.bills);
          setSummary(summaryRes);
        }
      })
      .catch(() => {
        // Leave charts empty if API is temporarily unreachable.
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
  const invoiceOverdue = invoices
    .filter((b) => b.status === "overdue")
    .reduce((s, b) => s + b.amount, 0);
  const quotationTotal = quotations.reduce(
    (s, q) => s + calculateQuotationTotals(q).grandTotal,
    0,
  );
  const activeCustomers = customers.filter((c) => c.status === "Active").length;
  const stockValue = stocks.reduce((s, i) => s + getStockValue(i), 0);
  const inStockCount = stocks.filter((i) => getStockStatus(i) === "In stock").length;
  const lowStockCount = stocks.filter((i) => getStockStatus(i) === "Low stock").length;
  const outStockCount = stocks.filter((i) => getStockStatus(i) === "Out of stock").length;
  const cashIn = pettyCash
    .filter((e) => e.type === "Cash In")
    .reduce((s, e) => s + getPettyCashAmount(e), 0);
  const cashOut = pettyCash
    .filter((e) => e.type === "Cash Out")
    .reduce((s, e) => s + getPettyCashAmount(e), 0);
  const cashBalance = cashIn - cashOut;

  const monthlyData = React.useMemo(() => {
    if (summary?.monthly && summary.monthly.length > 0) {
      return summary.monthly.map((m) => ({
        month: m.label,
        Total: Number(m.total.toFixed(2)),
        Paid: Number(m.paid.toFixed(2)),
        Unpaid: Number(m.unpaid.toFixed(2)),
      }));
    }
    const grouped = new Map<string, { Total: number; Paid: number; Unpaid: number }>();
    for (const bill of invoices) {
      const key = bill.dueDate.slice(0, 7);
      const curr = grouped.get(key) ?? { Total: 0, Paid: 0, Unpaid: 0 };
      curr.Total += bill.amount;
      if (bill.status === "paid") curr.Paid += bill.amount;
      else curr.Unpaid += bill.amount;
      grouped.set(key, curr);
    }
    return [...grouped.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-6)
      .map(([month, v]) => ({
        month,
        Total: Number(v.Total.toFixed(2)),
        Paid: Number(v.Paid.toFixed(2)),
        Unpaid: Number(v.Unpaid.toFixed(2)),
      }));
  }, [summary, invoices]);

  const categoryData = React.useMemo(() => {
    const map = new Map<string, number>();
    for (const bill of invoices) {
      map.set(bill.category, (map.get(bill.category) ?? 0) + bill.amount);
    }
    return [...map.entries()]
      .map(([name, value]) => ({ name, value: Number(value.toFixed(2)) }))
      .sort((a, b) => b.value - a.value);
  }, [invoices]);

  const valueComparisonData = React.useMemo(
    () => [
      { name: "Invoices", amount: Number(invoiceTotal.toFixed(2)) },
      { name: "Quotations", amount: Number(quotationTotal.toFixed(2)) },
      { name: "Inventory", amount: Number(stockValue.toFixed(2)) },
      { name: "Cash In", amount: Number(cashIn.toFixed(2)) },
      { name: "Cash Out", amount: Number(cashOut.toFixed(2)) },
    ],
    [invoiceTotal, quotationTotal, stockValue, cashIn, cashOut],
  );

  const stockChartData = React.useMemo(
    () => [
      { status: "In stock", count: inStockCount, fill: "#167a55" },
      { status: "Low stock", count: lowStockCount, fill: "#b7791f" },
      { status: "Out of stock", count: outStockCount, fill: "#c2416b" },
    ],
    [inStockCount, lowStockCount, outStockCount],
  );

  const cashFlowData = React.useMemo(() => {
    const sorted = [...pettyCash].sort((a, b) => a.date.localeCompare(b.date));
    return sorted.reduce<
      { date: string; Inflow: number; Outflow: number; Balance: number }[]
    >((acc, e) => {
      const amt = getPettyCashAmount(e);
      const prev = acc.length > 0 ? acc[acc.length - 1].Balance : 0;
      const balance = prev + (e.type === "Cash In" ? amt : -amt);
      acc.push({
        date: e.date.slice(5),
        Inflow: e.type === "Cash In" ? amt : 0,
        Outflow: e.type === "Cash Out" ? amt : 0,
        Balance: Number(balance.toFixed(2)),
      });
      return acc;
    }, []);
  }, [pettyCash]);

  const collectionRate = invoiceTotal > 0 ? Math.round((invoicePaid / invoiceTotal) * 100) : 0;
  const activeCustomerRate =
    customers.length > 0 ? Math.round((activeCustomers / customers.length) * 100) : 0;
  const stockHealthRate =
    stocks.length > 0 ? Math.round((inStockCount / stocks.length) * 100) : 0;
  const cashRetentionRate =
    cashIn > 0 ? Math.max(0, Math.min(100, Math.round((cashBalance / cashIn) * 100))) : 0;

  const improvementMetrics = [
    {
      label: "Invoice settlement rate",
      percent: collectionRate,
      detail: `${formatMoney(invoicePaid)} of ${formatMoney(invoiceTotal)} collected`,
      status: collectionRate >= 80 ? "Strong" : collectionRate >= 50 ? "Steady" : "Needs attention",
      healthy: collectionRate >= 80,
      href: "/reports/view?module=invoices",
    },
    {
      label: "Customer retention",
      percent: activeCustomerRate,
      detail: `${activeCustomers} of ${customers.length} customers active`,
      status: activeCustomerRate >= 75 ? "Strong" : activeCustomerRate >= 50 ? "Steady" : "Follow up",
      healthy: activeCustomerRate >= 75,
      href: "/reports/view?module=customers",
    },
    {
      label: "Stock availability",
      percent: stockHealthRate,
      detail: `${inStockCount} healthy · ${lowStockCount} low · ${outStockCount} out`,
      status: stockHealthRate >= 75 ? "Healthy" : "Restock needed",
      healthy: stockHealthRate >= 75,
      href: "/reports/view?module=stocks",
    },
    {
      label: "Petty cash reserve",
      percent: cashRetentionRate,
      detail: `${formatMoney(cashBalance)} remaining from ${formatMoney(cashIn)}`,
      status: cashRetentionRate >= 50 ? "Healthy" : "Low reserve",
      healthy: cashRetentionRate >= 50,
      href: "/reports/view?module=petty-cash",
    },
  ];

  function exportAllCsv() {
    downloadTableCsv(
      "business-analytics-summary.csv",
      ["Metric", "Value", "Status / Notes"],
      [
        ["Invoices Total", invoiceTotal.toFixed(2), `${collectionRate}% paid`],
        ["Invoices Overdue", invoiceOverdue.toFixed(2), `${invoices.filter((b) => b.status === "overdue").length} overdue`],
        ["Quotations Value", quotationTotal.toFixed(2), `${quotations.length} quotations`],
        ["Active Customers", String(activeCustomers), `${activeCustomerRate}% active`],
        ["Inventory Value", stockValue.toFixed(2), `${stockHealthRate}% in stock`],
        ["Petty Cash Balance", cashBalance.toFixed(2), `In ${cashIn.toFixed(2)} / Out ${cashOut.toFixed(2)}`],
      ],
    );
    notify("Exported analytics summary CSV");
  }

  return (
    <div className="page flex min-h-[calc(100svh-5.5rem)] w-full min-w-0 flex-1 flex-col gap-5">
      <header className="no-print flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <TrendingUpIcon className="size-5 text-primary" aria-hidden="true" />
          <h1
            className="text-[clamp(28px,3.6vw,40px)] leading-none font-normal tracking-[-0.01em]"
            style={{ fontFamily: "var(--font-display)" }}
          >
            Reports
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => window.print()}
          >
            <Printer className="size-3.5" aria-hidden="true" />
            Print
          </Button>
          <Button type="button" size="sm" onClick={exportAllCsv}>
            <Download className="size-3.5" aria-hidden="true" />
            Export CSV
          </Button>
        </div>
      </header>

      {/* Performance & Improvement Status */}
      <section
        className="grid w-full min-w-0 grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4"
        aria-label="Business performance status"
      >
        {improvementMetrics.map((metric) => (
          <Link
            key={metric.label}
            href={metric.href}
            className="group flex min-w-0 flex-col justify-between rounded-lg border border-border bg-card p-4 shadow-[var(--shadow-card)] transition-colors hover:border-[#c3bca8]"
          >
            <div className="flex items-start justify-between gap-2">
              <span className="text-xs font-medium text-muted-foreground">
                {metric.label}
              </span>
              <Badge
                variant={metric.healthy ? "default" : "secondary"}
                className="shrink-0 gap-1 text-[10.5px]"
              >
                {metric.healthy ? (
                  <CheckCircle2Icon className="size-3" aria-hidden="true" />
                ) : (
                  <AlertTriangleIcon className="size-3" aria-hidden="true" />
                )}
                {metric.status}
              </Badge>
            </div>

            <div className="mt-3 flex items-baseline justify-between gap-2">
              <span className="text-2xl font-semibold tracking-tight text-foreground tabular-nums">
                {metric.percent}%
              </span>
              <ArrowUpRightIcon
                className="size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-primary"
                aria-hidden="true"
              />
            </div>

            <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-muted">
              <div
                className={`h-full rounded-full transition-all ${
                  metric.healthy ? "bg-primary" : "bg-amber-600"
                }`}
                style={{ width: `${metric.percent}%` }}
              />
            </div>

            <p className="mt-2 truncate text-xs text-muted-foreground">
              {metric.detail}
            </p>
          </Link>
        ))}
      </section>

      {/* Main Charts Row */}
      <div className="grid w-full min-w-0 grid-cols-1 gap-5 xl:grid-cols-2">
        <section className="flex min-w-0 flex-col rounded-lg border border-border bg-card p-5 shadow-[var(--shadow-card)]">
          <div className="mb-4 flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-foreground">
                Monthly Billing Trend
              </h2>
              <p className="text-xs text-muted-foreground">
                Total, paid, and unpaid invoice amounts over the last 6 months
              </p>
            </div>
          </div>
          <div className="h-[280px] w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={monthlyData}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                <XAxis dataKey="month" tick={{ fontSize: 12 }} />
                <YAxis
                  tickFormatter={(v) => formatMoneyCompact(Number(v))}
                  tick={{ fontSize: 11 }}
                  width={60}
                />
                <Tooltip formatter={moneyTooltip} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Area
                  type="monotone"
                  dataKey="Paid"
                  stroke="#167a55"
                  fill="#167a55"
                  fillOpacity={0.18}
                  strokeWidth={2}
                />
                <Area
                  type="monotone"
                  dataKey="Unpaid"
                  stroke="#d1653f"
                  fill="#d1653f"
                  fillOpacity={0.14}
                  strokeWidth={2}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="flex min-w-0 flex-col rounded-lg border border-border bg-card p-5 shadow-[var(--shadow-card)]">
          <div className="mb-4 flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-foreground">
                Financial Value by Module
              </h2>
              <p className="text-xs text-muted-foreground">
                Side-by-side comparison across invoices, quotations, inventory, and cash
              </p>
            </div>
          </div>
          <div className="h-[280px] w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={valueComparisonData}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                <YAxis
                  tickFormatter={(v) => formatMoneyCompact(Number(v))}
                  tick={{ fontSize: 11 }}
                  width={60}
                />
                <Tooltip formatter={moneyTooltip} />
                <Bar dataKey="amount" name="Amount" radius={[6, 6, 0, 0]}>
                  {valueComparisonData.map((entry, idx) => (
                    <Cell
                      key={entry.name}
                      fill={CHART_COLORS[idx % CHART_COLORS.length]}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>

      {/* Secondary Charts Row */}
      <div className="grid w-full min-w-0 flex-1 grid-cols-1 gap-5 lg:grid-cols-3">
        <section className="flex min-w-0 flex-col rounded-lg border border-border bg-card p-5 shadow-[var(--shadow-card)]">
          <h2 className="text-sm font-semibold text-foreground">
            Invoices by Category
          </h2>
          <p className="mb-3 text-xs text-muted-foreground">
            Distribution of billed value across categories
          </p>
          <div className="h-[250px] w-full min-w-0">
            {categoryData.length === 0 ? (
              <div className="flex h-full items-center justify-center text-xs text-muted-foreground">
                No invoice category data yet
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={categoryData}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="48%"
                    innerRadius={52}
                    outerRadius={82}
                    paddingAngle={2}
                  >
                    {categoryData.map((entry, idx) => (
                      <Cell
                        key={entry.name}
                        fill={CHART_COLORS[idx % CHART_COLORS.length]}
                      />
                    ))}
                  </Pie>
                  <Tooltip formatter={moneyTooltip} />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                </PieChart>
              </ResponsiveContainer>
            )}
          </div>
        </section>

        <section className="flex min-w-0 flex-col rounded-lg border border-border bg-card p-5 shadow-[var(--shadow-card)]">
          <h2 className="text-sm font-semibold text-foreground">
            Inventory Stock Health
          </h2>
          <p className="mb-3 text-xs text-muted-foreground">
            Item counts by stock availability status
          </p>
          <div className="h-[250px] w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={stockChartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                <XAxis dataKey="status" tick={{ fontSize: 12 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} width={36} />
                <Tooltip />
                <Bar dataKey="count" name="Items" radius={[6, 6, 0, 0]}>
                  {stockChartData.map((item) => (
                    <Cell key={item.status} fill={item.fill} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="flex min-w-0 flex-col rounded-lg border border-border bg-card p-5 shadow-[var(--shadow-card)]">
          <h2 className="text-sm font-semibold text-foreground">
            Petty Cash Balance Trend
          </h2>
          <p className="mb-3 text-xs text-muted-foreground">
            Running cash balance across recorded vouchers
          </p>
          <div className="h-[250px] w-full min-w-0">
            {cashFlowData.length === 0 ? (
              <div className="flex h-full items-center justify-center text-xs text-muted-foreground">
                No petty cash entries yet
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={cashFlowData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                  <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                  <YAxis
                    tickFormatter={(v) => formatMoneyCompact(Number(v))}
                    tick={{ fontSize: 11 }}
                    width={54}
                  />
                  <Tooltip formatter={moneyTooltip} />
                  <Area
                    type="monotone"
                    dataKey="Balance"
                    stroke="#0f8a8a"
                    fill="#0f8a8a"
                    fillOpacity={0.18}
                    strokeWidth={2}
                  />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}

export default function ReportsPage() {
  const { auth } = useAuth();
  const orgId = auth?.activeOrgId ?? auth?.organizations[0]?.id ?? 0;
  if (!auth || !orgId) return null;
  return <ReportsChartsInner key={orgId} orgId={orgId} />;
}
