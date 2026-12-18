"use client";

import { usePathname } from "next/navigation";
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
        <NavUser />
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}
