import Link from "next/link";
import type { Metadata } from "next";
import { AppShell, PageHeader } from "@/components/app-shell";
import { IconPlus, IconReceipt } from "@/components/icons";
import { requireClinic } from "@/lib/clinic";

export const metadata: Metadata = { title: "Billing — ClinicDesk" };

const IST_OFFSET = "+05:30";

function istMidnight() {
  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
  }).format(new Date());
  return new Date(`${today}T00:00:00${IST_OFFSET}`);
}

const inr = (v: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(v);

const STATUS_STYLES: Record<string, string> = {
  draft: "bg-slate-100 text-slate-600",
  unpaid: "bg-amber-50 text-amber-800",
  partial: "bg-sky-50 text-sky-700",
  paid: "bg-brand-50 text-brand-800",
  void: "bg-red-50 text-red-700",
};

type InvoiceRow = {
  id: string;
  invoice_no: string;
  status: string;
  total: string;
  amount_paid: string;
  issued_at: string;
  patients: { full_name: string } | null;
};

export default async function BillingPage() {
  const { supabase, user, membership } = await requireClinic();
  const clinicName = membership.clinics?.name ?? "Clinic";
  const clinicId = membership.clinic_id;
  const dayStart = istMidnight();

  const [{ data: invData }, { data: payToday }, { data: openData }] =
    await Promise.all([
      supabase
        .from("invoices")
        .select("id, invoice_no, status, total, amount_paid, issued_at, patients(full_name)")
        .eq("clinic_id", clinicId)
        .order("issued_at", { ascending: false })
        .limit(50),
      supabase
        .from("payments")
        .select("amount")
        .eq("clinic_id", clinicId)
        .gte("paid_at", dayStart.toISOString()),
      supabase
        .from("invoices")
        .select("total, amount_paid")
        .eq("clinic_id", clinicId)
        .in("status", ["unpaid", "partial"]),
    ]);

  const invoices = (invData as unknown as InvoiceRow[] | null) ?? [];
  const collected = ((payToday ?? []) as { amount: string }[]).reduce(
    (s, p) => s + Number(p.amount),
    0,
  );
  const outstanding = ((openData ?? []) as { total: string; amount_paid: string }[]).reduce(
    (s, i) => s + Number(i.total) - Number(i.amount_paid),
    0,
  );

  return (
    <AppShell
      clinicName={clinicName}
      userEmail={user.email ?? ""}
      role={membership.role}
      active="/billing"
    >
      <PageHeader
        eyebrow="Money"
        title="Billing"
        subtitle="Invoices, collections and pending dues."
        actions={
          <Link href="/billing/new" className="btn-primary">
            <IconPlus className="size-3.5" />
            New invoice
          </Link>
        }
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <Metric label="Collected today" value={inr(collected)} note="All payment modes" accent />
        <Metric label="Outstanding" value={inr(outstanding)} note="Unpaid + partial" />
        <Metric label="Invoices" value={String(invoices.length)} note="Most recent 50" />
      </div>

      <div className="card mt-6 overflow-hidden">
        {invoices.length === 0 ? (
          <div className="px-6 py-16 text-center">
            <div className="mx-auto grid size-12 place-items-center rounded-2xl bg-slate-100 text-slate-400">
              <IconReceipt className="size-5" />
            </div>
            <p className="mt-4 text-sm font-medium text-slate-700">
              No invoices yet
            </p>
            <p className="mt-1 text-sm text-slate-500">
              Create one after a consultation to start tracking payments.
            </p>
            <Link href="/billing/new" className="btn-primary mt-5">
              <IconPlus className="size-3.5" />
              New invoice
            </Link>
          </div>
        ) : (
          <table className="w-full">
            <thead className="border-b border-slate-100 bg-slate-50/60">
              <tr>
                <th className="th">Invoice</th>
                <th className="th">Patient</th>
                <th className="th text-right">Total</th>
                <th className="th text-right">Due</th>
                <th className="th">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {invoices.map((inv) => {
                const due = Number(inv.total) - Number(inv.amount_paid);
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
                        {new Date(inv.issued_at).toLocaleDateString("en-IN", {
                          day: "2-digit",
                          month: "short",
                          timeZone: "Asia/Kolkata",
                        })}
                      </p>
                    </td>
                    <td className="td">{inv.patients?.full_name ?? "—"}</td>
                    <td className="td text-right tabular-nums">
                      {inr(Number(inv.total))}
                    </td>
                    <td className="td text-right tabular-nums">
                      {inr(Math.max(due, 0))}
                    </td>
                    <td className="td">
                      <span
                        className={`chip capitalize ${
                          STATUS_STYLES[inv.status] ?? "bg-slate-100 text-slate-600"
                        }`}
                      >
                        {inv.status}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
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
