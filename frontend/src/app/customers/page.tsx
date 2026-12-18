"use client";

import { UsersIcon } from "lucide-react";

import Stats07 from "@/components/stats-07";

export default function CustomersPage() {
  return (
    <div className="page">
      <header className="page-head">
        <div>
          <p className="eyebrow">Directory</p>
          <h1>Customers</h1>
          <p className="page-sub">
            Keep track of customer contacts, billing details, and history.
          </p>
        </div>
      </header>

      <Stats07
        ariaLabel="Customer statistics"
        items={[
          { name: "Total customers", percent: 0, value: "0", detail: "No records yet", fill: "var(--chart-1)" },
          { name: "Active accounts", percent: 0, value: "0", detail: "0% active", fill: "var(--chart-2)" },
          { name: "Repeat buyers", percent: 0, value: "0", detail: "0% returning", fill: "var(--chart-3)" },
          { name: "Follow-ups", percent: 0, value: "0", detail: "Nothing pending", fill: "var(--chart-4)" },
        ]}
      />

      <section className="card empty-state flex-1">
        <div className="empty-icon">
          <UsersIcon className="size-5" />
        </div>
        <h3>No customers module yet</h3>
        <p>
          Customer profiles and account histories will live here once this
          section is connected to the backend.
        </p>
      </section>
    </div>
  );
}
