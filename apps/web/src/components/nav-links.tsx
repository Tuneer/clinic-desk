"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  IconBell,
  IconCalendar,
  IconChart,
  IconHome,
  IconReceipt,
  IconSettings,
  IconUsers,
} from "@/components/icons";

const NAV = [
  { href: "/dashboard", label: "Dashboard", icon: IconHome },
  { href: "/patients", label: "Patients", icon: IconUsers },
  { href: "/appointments", label: "Appointments", icon: IconCalendar },
  { href: "/billing", label: "Billing", icon: IconReceipt },
  { href: "/reminders", label: "Reminders", icon: IconBell },
  { href: "/reports", label: "Reports", icon: IconChart },
  { href: "/settings", label: "Settings", icon: IconSettings },
];

function isActive(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function NavLinks({ variant }: { variant: "desktop" | "mobile" }) {
  const pathname = usePathname() ?? "";

  if (variant === "mobile") {
    return (
      <>
        {NAV.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            className={`whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-medium ${
              isActive(pathname, item.href)
                ? "bg-brand-50 text-brand-800"
                : "text-slate-600"
            }`}
          >
            {item.label}
          </Link>
        ))}
      </>
    );
  }

  return (
    <>
      {NAV.map((item) => {
        const Icon = item.icon;
        const active = isActive(pathname, item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            className={`group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
              active
                ? "bg-brand-50 text-brand-800"
                : "text-slate-600 hover:bg-slate-100/80 hover:text-slate-900"
            }`}
          >
            <Icon
              className={`size-[18px] ${
                active
                  ? "text-brand-700"
                  : "text-slate-400 group-hover:text-slate-600"
              }`}
            />
            {item.label}
          </Link>
        );
      })}
    </>
  );
}
