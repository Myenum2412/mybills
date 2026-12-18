"use client";

import { BarChart3Icon } from "lucide-react";

import Stats07 from "@/components/stats-07";

export default function ReportsPage() {
  return (
    <div className="page">
      <header className="page-head">
        <div>
          <p className="eyebrow">Analytics</p>
          <h1>Reports</h1>
          <p className="page-sub">
            Review financial summaries, sales performance, and downloadable
            statements.
          </p>
        </div>
      </header>

      <Stats07
        ariaLabel="Report statistics"
        items={[
          { name: "Generated", percent: 0, value: "0", detail: "No reports yet", fill: "var(--chart-1)" },
          { name: "Scheduled", percent: 0, value: "0", detail: "0 automated", fill: "var(--chart-2)" },
          { name: "Exported", percent: 0, value: "0", detail: "0 downloads", fill: "var(--chart-3)" },
          { name: "Shared", percent: 0, value: "0", detail: "0 shared links", fill: "var(--chart-4)" },
        ]}
      />

      <section className="card empty-state flex-1">
        <div className="empty-icon">
          <BarChart3Icon className="size-5" />
        </div>
        <h3>No reports module yet</h3>
        <p>
          Exportable summaries, tax reports, and trend breakdowns will live here
          once connected to the backend.
        </p>
      </section>
    </div>
  );
}
