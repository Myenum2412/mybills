"use client";

import { useEffect, useState } from "react";

import { useApp } from "@/components/AppProvider";
import {
  IconAlert,
  IconChevronLeft,
  IconChevronRight,
  IconPlus,
} from "@/components/Icons";
import { DashboardSkeleton } from "@/components/Skeletons";
import Stats07 from "@/components/stats-07";
import { api, getErrorMessage } from "@/lib/api";
import {
  currentMonthParam,
  formatMoney,
  formatMonthYear,
  shiftMonth,
} from "@/lib/format";
import type { Summary } from "@/lib/types";

interface Loaded {
  key: string;
  data?: Summary;
  error?: string;
}

export default function DashboardPage() {
  const { version, openNewBill } = useApp();
  const [month, setMonth] = useState(currentMonthParam);
  const [reloadKey, setReloadKey] = useState(0);
  const requestKey = `${month}|${version}|${reloadKey}`;
  const [loaded, setLoaded] = useState<Loaded>({ key: "" });

  useEffect(() => {
    let cancelled = false;
    api
      .summary(month)
      .then((data) => {
        if (!cancelled) setLoaded({ key: requestKey, data });
      })
      .catch((error: unknown) => {
        if (!cancelled)
          setLoaded({ key: requestKey, error: getErrorMessage(error) });
      });
    return () => {
      cancelled = true;
    };
  }, [month, requestKey]);

  const loading = loaded.key !== requestKey;
  const summary = loaded.data;
  const error = loading ? null : loaded.error;

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <p className="eyebrow">Overview</p>
          <h1>Dashboard</h1>
          <p className="page-sub">
            Every bill in one calm place — due dates, payments, and spending.
          </p>
        </div>
        <div className="page-actions">
          <div className="month-switcher" role="group" aria-label="Selected month">
            <button
              type="button"
              className="icon-btn"
              onClick={() => setMonth((m) => shiftMonth(m, -1))}
              aria-label="Previous month"
            >
              <IconChevronLeft width={17} height={17} />
            </button>
            <span className="month-label" aria-live="polite">
              {formatMonthYear(month)}
            </span>
            <button
              type="button"
              className="icon-btn"
              onClick={() => setMonth((m) => shiftMonth(m, 1))}
              aria-label="Next month"
            >
              <IconChevronRight width={17} height={17} />
            </button>
          </div>
          <button type="button" className="btn btn-primary" onClick={openNewBill}>
            <IconPlus width={17} height={17} />
            New bill
          </button>
        </div>
      </header>

      {!summary && loading && <DashboardSkeleton />}

      {!summary && !loading && error && (
        <div className="card error-card" role="alert">
          <div className="empty-icon error">
            <IconAlert width={22} height={22} />
          </div>
          <h3>Couldn&apos;t load your dashboard</h3>
          <p>{error}</p>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => setReloadKey((key) => key + 1)}
          >
            Try again
          </button>
        </div>
      )}

      {summary && (
        <Stats07
          ariaLabel="Dashboard key figures"
          items={[
            {
              name: "Due this month",
              percent: summary.totals.count > 0 ? 100 : 0,
              value: formatMoney(summary.totals.total),
              detail: `${summary.totals.count} bill${summary.totals.count === 1 ? "" : "s"} due`,
              fill: "var(--chart-1)",
            },
            {
              name: "Paid",
              percent:
                summary.totals.total > 0
                  ? (summary.totals.paid / summary.totals.total) * 100
                  : 0,
              value: formatMoney(summary.totals.paid),
              detail: `${summary.totals.paidCount} settled`,
              fill: "var(--chart-2)",
            },
            {
              name: "Outstanding",
              percent:
                summary.totals.total > 0
                  ? (summary.totals.outstanding / summary.totals.total) * 100
                  : 0,
              value: formatMoney(summary.totals.outstanding),
              detail: `${summary.totals.unpaidCount} unpaid`,
              fill: "var(--chart-3)",
            },
            {
              name: "Overdue",
              percent:
                summary.overdue.total > 0
                  ? (summary.overdue.total /
                      Math.max(summary.totals.total, summary.overdue.total)) *
                    100
                  : 0,
              value: formatMoney(summary.overdue.total),
              detail:
                summary.overdue.count > 0
                  ? `${summary.overdue.count} past due`
                  : "Nothing past due",
              fill: "var(--destructive)",
            },
          ]}
        />
      )}
    </div>
  );
}
