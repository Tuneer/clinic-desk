import Link from "next/link";
import type { Metadata } from "next";
import { AppShell, PageHeader } from "@/components/app-shell";
import { IconChevronRight, IconReceipt } from "@/components/icons";
import { requireClinic } from "@/lib/clinic";

export const metadata: Metadata = { title: "Reports — ClinicDesk" };

const IST_OFFSET = "+05:30";
const METHODS = ["cash", "upi", "card", "bank_transfer", "other"] as const;
const METHOD_LABELS: Record<string, string> = {
  cash: "Cash",
  upi: "UPI",
  card: "Card",
  bank_transfer: "Bank transfer",
  other: "Other",
};

const inr = (v: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: v % 1 === 0 ? 0 : 2,
  }).format(v);

const dateFmt = new Intl.DateTimeFormat("en-IN", {
  day: "2-digit",
  month: "short",
  year: "numeric",
  timeZone: "Asia/Kolkata",
});

const dateTimeFmt = new Intl.DateTimeFormat("en-IN", {
  day: "2-digit",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  hour12: true,
  timeZone: "Asia/Kolkata",
});

type PaymentRow = {
  id: string;
  amount: string;
  method: string;
  paid_at: string;
  invoices: { invoice_no: string; patients: { full_name: string } | null } | null;
};

type OpenInvoice = {
  id: string;
  invoice_no: string;
  status: string;
  total: string;
  amount_paid: string;
  issued_at: string;
  patients: { full_name: string; phone: string } | null;
};

export default async function ReportsPage() {
  const { supabase, user, membership } = await requireClinic();
  const clinicId = membership.clinic_id;

  const todayIst = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
  }).format(new Date());
  const dayStart = new Date(`${todayIst}T00:00:00${IST_OFFSET}`);
  const monthStart = new Date(`${todayIst.slice(0, 8)}01T00:00:00${IST_OFFSET}`);
  const monthLabel = new Intl.DateTimeFormat("en-IN", {
    month: "long",
    year: "numeric",
    timeZone: "Asia/Kolkata",
  }).format(monthStart);

  const [
    { data: payData },
    { data: openData },
    { data: monthInvData },
  ] = await Promise.all([
    supabase
      .from("payments")
      .select("id, amount, method, paid_at, invoices(invoice_no, patients(full_name))")
      .eq("clinic_id", clinicId)
      .gte("paid_at", monthStart.toISOString())
      .order("paid_at", { ascending: false })
      .limit(1000),
    supabase
      .from("invoices")
      .select("id, invoice_no, status, total, amount_paid, issued_at, patients(full_name, phone)")
      .eq("clinic_id", clinicId)
      .in("status", ["unpaid", "partial"])
      .order("issued_at", { ascending: true }),
    supabase
      .from("invoices")
      .select("total, status")
      .eq("clinic_id", clinicId)
      .gte("issued_at", monthStart.toISOString()),
  ]);

  const payments = (payData as unknown as PaymentRow[] | null) ?? [];
  const openInvoices = (openData as unknown as OpenInvoice[] | null) ?? [];
  const monthInvoices = (monthInvData as { total: string; status: string }[] | null) ?? [];

  const dayStartMs = dayStart.getTime();
  let collectedToday = 0;
  let collectedMonth = 0;
  const byMethod: Record<string, number> = Object.fromEntries(
    METHODS.map((m) => [m, 0]),
  );
  for (const p of payments) {
    const amount = Number(p.amount);
    collectedMonth += amount;
    if (new Date(p.paid_at).getTime() >= dayStartMs) collectedToday += amount;
    byMethod[p.method] = (byMethod[p.method] ?? 0) + amount;
  }

  const billedMonth = monthInvoices
    .filter((i) => i.status !== "void")
    .reduce((s, i) => s + Number(i.total), 0);
  const outstanding = openInvoices.reduce(
    (s, i) => s + Math.max(Number(i.total) - Number(i.amount_paid), 0),
    0,
  );
  const maxMethod = Math.max(...METHODS.map((m) => byMethod[m] ?? 0), 1);

  return (
    <AppShell
      clinicName={membership.clinics?.name ?? "Clinic"}
      userEmail={user.email ?? ""}
      role={membership.role}
      active="/reports"
    >
      <PageHeader
        eyebrow="Insights"
        title="Reports"
        subtitle={`Collections and dues for ${monthLabel}.`}
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Metric label="Collected today" value={inr(collectedToday)} note="All payment modes" accent />
        <Metric label="Collected in month" value={inr(collectedMonth)} note={`${payments.length} payments`} />
        <Metric label="Billed in month" value={inr(billedMonth)} note="Excluding void invoices" />
        <Metric label="Outstanding" value={inr(outstanding)} note={`${openInvoices.length} open invoices`} />
      </div>

      <div className="mt-6 grid items-start gap-6 lg:grid-cols-5">
        <section className="card overflow-hidden lg:col-span-2">
          <div className="border-b border-slate-100 px-5 py-4">
            <h2 className="text-sm font-semibold">Collections by mode</h2>
            <p className="text-xs text-slate-500">{monthLabel}</p>
          </div>
          <ul className="space-y-4 px-5 py-5">
            {METHODS.map((m) => {
              const value = byMethod[m] ?? 0;
              const pct = collectedMonth > 0 ? Math.round((value / collectedMonth) * 100) : 0;
              return (
                <li key={m}>
                  <div className="flex items-center justify-between text-sm">
                    <span className="font-medium text-slate-700">{METHOD_LABELS[m]}</span>
                    <span className="tabular-nums text-slate-600">
                      {inr(value)}
                      <span className="ml-2 text-xs text-slate-400">{pct}%</span>
                    </span>
                  </div>
                  <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full bg-brand-600"
                      style={{ width: `${Math.round((value / maxMethod) * 100)}%` }}
                    />
                  </div>
                </li>
              );
            })}
          </ul>
        </section>

        <section className="card overflow-hidden lg:col-span-3">
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
            <div>
              <h2 className="text-sm font-semibold">Outstanding dues</h2>
              <p className="text-xs text-slate-500">
                {openInvoices.length} invoices · {inr(outstanding)} pending
              </p>
            </div>
            <Link href="/billing" className="btn-ghost text-brand-700 hover:bg-brand-50">
              Billing <IconChevronRight className="size-3.5" />
            </Link>
          </div>
          {openInvoices.length === 0 ? (
            <div className="px-5 py-12 text-center">
              <div className="mx-auto grid size-11 place-items-center rounded-2xl bg-brand-50 text-brand-700">
                <IconReceipt className="size-5" />
              </div>
              <p className="mt-3 text-sm font-medium text-slate-700">Nothing pending</p>
              <p className="mt-1 text-sm text-slate-500">
                Every invoice has been settled in full.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="border-b border-slate-100 bg-slate-50/60">
                  <tr>
                    <th className="th">Invoice</th>
                    <th className="th">Patient</th>
                    <th className="th text-right">Due</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {openInvoices.map((inv) => {
                    const due = Math.max(Number(inv.total) - Number(inv.amount_paid), 0);
                    return (
                      <tr key={inv.id} className="transition hover:bg-slate-50/60">
                        <td className="td">
                          <Link
                            href={`/billing/${inv.id}`}
                            className="font-medium text-brand-700 hover:underline"
                          >
                            {inv.invoice_no}
                          </Link>
                          <p className="text-xs text-slate-400">
                            {dateFmt.format(new Date(inv.issued_at))} ·{" "}
                            <span className="capitalize">{inv.status}</span>
                          </p>
                        </td>
                        <td className="td">
                          {inv.patients?.full_name ?? "—"}
                          <p className="text-xs text-slate-400">{inv.patients?.phone}</p>
                        </td>
                        <td className="td text-right font-medium tabular-nums">
                          {inr(due)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      <section className="card mt-6 overflow-hidden">
        <div className="border-b border-slate-100 px-5 py-4">
          <h2 className="text-sm font-semibold">Recent payments</h2>
          <p className="text-xs text-slate-500">Latest 20 collections in {monthLabel}</p>
        </div>
        {payments.length === 0 ? (
          <p className="px-5 py-10 text-sm text-slate-500">
            No payments recorded this month yet.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="border-b border-slate-100 bg-slate-50/60">
                <tr>
                  <th className="th">When</th>
                  <th className="th">Invoice</th>
                  <th className="th">Patient</th>
                  <th className="th">Mode</th>
                  <th className="th text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {payments.slice(0, 20).map((p) => (
                  <tr key={p.id}>
                    <td className="td whitespace-nowrap text-slate-500">
                      {dateTimeFmt.format(new Date(p.paid_at))}
                    </td>
                    <td className="td font-medium">
                      {p.invoices?.invoice_no ?? "—"}
                    </td>
                    <td className="td">{p.invoices?.patients?.full_name ?? "—"}</td>
                    <td className="td">{METHOD_LABELS[p.method] ?? p.method}</td>
                    <td className="td text-right font-medium tabular-nums">
                      {inr(Number(p.amount))}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </AppShell>
  );
}

function Metric({
  label,
  value,
  note,
  accent,
}: {
  label: string;
  value: string;
  note: string;
  accent?: boolean;
}) {
  return (
    <div className={`card p-5 ${accent ? "ring-1 ring-brand-600/10" : ""}`}>
      <p className="text-[13px] font-medium text-slate-500">{label}</p>
      <p className="mt-1.5 text-[26px] font-semibold leading-none tracking-tight tabular-nums">
        {value}
      </p>
      <p className="mt-1.5 text-xs text-slate-400">{note}</p>
    </div>
  );
}
