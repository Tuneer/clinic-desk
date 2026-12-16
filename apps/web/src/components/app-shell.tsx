import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import {
  IconBell,
  IconCalendar,
  IconChart,
  IconHome,
  IconLogout,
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

export function AppShell({
  clinicName,
  userEmail,
  role,
  active,
  children,
}: {
  clinicName: string;
  userEmail: string;
  role: string;
  active: string;
  children: React.ReactNode;
}) {
  async function signOut() {
    "use server";
    const supabase = await createClient();
    await supabase.auth.signOut();
    redirect("/login");
  }

  const initials = clinicName
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join("");

  return (
    <div className="flex min-h-dvh">
      <aside className="fixed inset-y-0 left-0 z-20 hidden w-64 flex-col border-r border-slate-200/80 bg-white/85 backdrop-blur lg:flex print:hidden">
        <div className="flex items-center gap-3 px-5 py-5">
          <div className="grid size-10 place-items-center rounded-xl bg-gradient-to-br from-brand-600 to-emerald-500 text-sm font-bold text-white shadow-sm">
            {initials || "C"}
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold tracking-tight">
              {clinicName}
            </p>
            <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-brand-700">
              {role} workspace
            </p>
          </div>
        </div>

        <nav className="mt-2 flex flex-1 flex-col gap-0.5 px-3">
          {NAV.map((item) => {
            const Icon = item.icon;
            const isActive = active === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
                  isActive
                    ? "bg-brand-50 text-brand-800"
                    : "text-slate-600 hover:bg-slate-100/80 hover:text-slate-900"
                }`}
              >
                <Icon
                  className={`size-[18px] ${
                    isActive
                      ? "text-brand-700"
                      : "text-slate-400 group-hover:text-slate-600"
                  }`}
                />
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="border-t border-slate-200/80 p-3">
          <div className="flex items-center gap-3 rounded-xl px-2 py-2">
            <div className="grid size-8 shrink-0 place-items-center rounded-full bg-slate-100 text-xs font-semibold text-slate-600">
              {userEmail.slice(0, 2).toUpperCase()}
            </div>
            <p className="min-w-0 flex-1 truncate text-xs text-slate-500">
              {userEmail}
            </p>
            <form action={signOut}>
              <button
                type="submit"
                title="Sign out"
                className="grid size-8 place-items-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
              >
                <IconLogout />
              </button>
            </form>
          </div>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col lg:pl-64 print:pl-0">
        <header className="sticky top-0 z-10 flex items-center gap-3 border-b border-slate-200/80 bg-white/80 px-4 py-3 backdrop-blur lg:hidden print:hidden">
          <div className="grid size-8 place-items-center rounded-lg bg-gradient-to-br from-brand-600 to-emerald-500 text-xs font-bold text-white">
            {initials || "C"}
          </div>
          <p className="min-w-0 flex-1 truncate text-sm font-semibold">
            {clinicName}
          </p>
          <form action={signOut}>
            <button
              type="submit"
              className="grid size-8 place-items-center rounded-lg text-slate-400 hover:bg-slate-100"
            >
              <IconLogout />
            </button>
          </form>
        </header>

        <nav className="flex gap-1 overflow-x-auto border-b border-slate-200/80 bg-white/60 px-3 py-2 backdrop-blur lg:hidden print:hidden">
          {NAV.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className={`whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-medium ${
                active === item.href
                  ? "bg-brand-50 text-brand-800"
                  : "text-slate-600"
              }`}
            >
              {item.label}
            </Link>
          ))}
        </nav>

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 lg:py-8">
          {children}
        </main>
      </div>
    </div>
  );
}

export function PageHeader({
  eyebrow,
  title,
  subtitle,
  actions,
}: {
  eyebrow?: string;
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        {eyebrow ? <p className="eyebrow mb-1">{eyebrow}</p> : null}
        <h1 className="text-[26px] font-semibold leading-tight tracking-[-0.02em]">
          {title}
        </h1>
        {subtitle ? (
          <p className="mt-1 text-sm text-slate-500">{subtitle}</p>
        ) : null}
      </div>
      {actions ? <div className="flex items-center gap-2 print:hidden">{actions}</div> : null}
    </div>
  );
}
