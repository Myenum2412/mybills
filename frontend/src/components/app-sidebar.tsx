"use client";

import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import {
  BarChart3Icon,
  FileSpreadsheetIcon,
  FileTextIcon,
  LayoutDashboardIcon,
  PackageIcon,
  SettingsIcon,
  UsersIcon,
  WalletIcon,
} from "lucide-react";

import { NavMain } from "@/components/nav-main";
import { NavUser } from "@/components/nav-user";
import { OrgMenu } from "@/components/org-menu";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarRail,
} from "@/components/ui/sidebar";
import { api } from "@/lib/api";
import type { HealthResponse } from "@/lib/types";

function DbStatus() {
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [offline, setOffline] = useState(false);

  useEffect(() => {
    let cancelled = false;

    const load = () => {
      api
        .health()
        .then((result) => {
          if (!cancelled) {
            setHealth(result);
            setOffline(false);
          }
        })
        .catch(() => {
          if (!cancelled) {
            setHealth(null);
            setOffline(true);
          }
        });
    };

    load();
    const timer = setInterval(load, 30000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, []);

  let statusClass = "pending";
  let statusMain = "Connecting…";
  let statusSub = "checking database";

  if (offline) {
    statusClass = "down";
    statusMain = "API offline";
    statusSub = "backend unreachable";
  } else if (health) {
    statusClass = "up";
    const pgrustVersion = health.version.match(/pgrust\s+([^,)]+)/i)?.[1];
    if (health.database === "pgrust") {
      statusMain = pgrustVersion ? `pgrust ${pgrustVersion}` : "pgrust";
    } else {
      statusMain = health.database;
    }
    statusSub = "database connected";
  }

  return (
    <div className={`db-status db-${statusClass}`} title={health?.version}>
      <span className="db-dot" aria-hidden="true" />
      <span className="db-text">
        <span>{statusMain}</span>
        <small>{statusSub}</small>
      </span>
    </div>
  );
}

export function AppSidebar(props: React.ComponentProps<typeof Sidebar>) {
  const pathname = usePathname();

  const isDashboard = pathname === "/dashboard" || pathname === "/";
  const isInvoices = pathname.startsWith("/invoices");
  const isCustomers = pathname.startsWith("/customers");
  const isQuotations = pathname.startsWith("/quotations");
  const isStocks = pathname.startsWith("/stocks");
  const isPettyCash = pathname.startsWith("/petty-cash");
  const isReports = pathname.startsWith("/reports");
  const isSettings =
    pathname.startsWith("/settings") || pathname.startsWith("/users");

  const items = [
    {
      title: "Dashboard",
      url: "/dashboard",
      icon: <LayoutDashboardIcon className="size-[17px]" />,
      active: isDashboard,
    },
    {
      title: "Invoice",
      url: "/invoices",
      icon: <FileTextIcon className="size-[17px]" />,
      active: isInvoices,
    },
    {
      title: "Customers",
      url: "/customers",
      icon: <UsersIcon className="size-[17px]" />,
      active: isCustomers,
    },
    {
      title: "Quotations",
      url: "/quotations",
      icon: <FileSpreadsheetIcon className="size-[17px]" />,
      active: isQuotations,
    },
    {
      title: "Stocks",
      url: "/stocks",
      icon: <PackageIcon className="size-[17px]" />,
      active: isStocks,
    },
    {
      title: "Petty Cash",
      url: "/petty-cash",
      icon: <WalletIcon className="size-[17px]" />,
      active: isPettyCash,
    },
    {
      title: "Reports",
      url: "/reports",
      icon: <BarChart3Icon className="size-[17px]" />,
      active: isReports,
    },
    {
      title: "Settings",
      url: "/settings",
      icon: <SettingsIcon className="size-[17px]" />,
      active: isSettings,
    },
  ];

  return (
    <Sidebar collapsible="icon" {...props}>
      <SidebarHeader>
        <OrgMenu />
      </SidebarHeader>

      <SidebarContent>
        <NavMain items={items} />
      </SidebarContent>

      <SidebarFooter>
        <div className="px-1 pb-1 group-data-[collapsible=icon]:hidden">
          <DbStatus />
        </div>
        <NavUser />
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}
