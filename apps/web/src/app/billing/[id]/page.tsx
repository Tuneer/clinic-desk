import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { AppHeader } from "@/components/app-header";
import { requireClinic } from "@/lib/clinic";

export const metadata: Metadata = { title: "Invoice — ClinicDesk" };

const inr = (v: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(v);

const dt = (iso: string) =>
  new Date(iso).toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Kolkata",
  });

type Invoice = {
  id: string;
  invoice_no: string;
  status: string;
  subtotal: string;
  tax_rate: string;
  tax_amount: string;
  total: string;
  amount_paid: string;
  issued_at: string;
  patients: { full_name: string; phone: string } | null;
};

type Item = {
  id: string;
  description: string;
  qty: string;
  unit_price: string;
  line_total: string;
};

type Payment = {
  id: string;
  amount: string;
  method: string;
  reference: string | null;
  paid_at: string;
};

async function recordPayment(formData: FormData) {
  "use server";
  const { supabase, user, membership } = await requireClinic();
  const invoiceId = String(formData.get("invoice_id") ?? "");
  const amount = Number(formData.get("amount") ?? 0);
  const method = String(formData.get("method") ?? "cash");
  const reference = String(formData.get("reference") ?? "").trim() || null;

  const allowed = ["cash", "upi", "card", "bank_transfer", "other"];
  if (!invoiceId || !(amount > 0) || !allowed.includes(method)) {
    redirect(`/billing/${invoiceId}`);
  }

  const { error } = await supabase.from("payments").insert({
    invoice_id: invoiceId,
    clinic_id: membership.clinic_id,
    amount,
    method,
    reference,
    recorded_by: user.id,
  });
  if (error) throw new Error(error.message);

  const [{ data: invoices }, { data: payments }] = await Promise.all([
    supabase
      .from("invoices")
      .select("total, amount_paid")
      .eq("id", invoiceId)
      .eq("clinic_id", membership.clinic_id)
      .single(),
    supabase.from("payments").select("amount").eq("invoice_id", invoiceId),
  ]);

  if (invoices) {
    const total = Number(invoices.total);
    const paid = ((payments ?? []) as { amount: string }[]).reduce(
      (s, p) => s + Number(p.amount),
      0,
    );
    const status = paid <= 0 ? "unpaid" : paid + 0.005 < total ? "partial" : "paid";
    await supabase
      .from("invoices")
      .update({ amount_paid: paid, status })
      .eq("id", invoiceId)
      .eq("clinic_id", membership.clinic_id);
  }

  revalidatePath("/billing");
  revalidatePath(`/billing/${invoiceId}`);
  redirect(`/billing/${invoiceId}`);
}

export default async function InvoicePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const { supabase, membership } = await requireClinic();
  const clinicName = membership.clinics?.name ?? "Clinic";

  const { data: invoiceData } = await supabase
    .from("invoices")
    .select(
      "id, invoice_no, status, subtotal, tax_rate, tax_amount, total, amount_paid, issued_at, patients(full_name, phone)",
    )
    .eq("id", id)
    .eq("clinic_id", membership.clinic_id)
    .maybeSingle();

  if (!invoiceData) notFound();
  const invoice = invoiceData as unknown as Invoice;

  const [{ data: itemData }, { data: paymentData }] = await Promise.all([
    supabase
      .from("invoice_items")
      .select("id, description, qty, unit_price, line_total")
      .eq("invoice_id", id)
      .order("position"),
    supabase
      .from("payments")
      .select("id, amount, method, reference, paid_at")
      .eq("invoice_id", id)
      .order("paid_at", { ascending: false }),
  ]);

  const items = (itemData as Item[] | null) ?? [];
  const payments = (paymentData as Payment[] | null) ?? [];
  const due = Number(invoice.total) - Number(invoice.amount_paid);

  return (
    <div className="min-h-dvh">
      <AppHeader clinicName={clinicName} active="/billing" />
      <main className="mx-auto max-w-4xl px-6 py-8">
        <a href="/billing" className="text-sm font-medium text-teal-700 hover:underline">
          ← All invoices
        </a>

        <div className="mt-4 flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">{invoice.invoice_no}</h1>
            <p className="mt-1 text-sm text-slate-500">
              {invoice.patients?.full_name} · {invoice.patients?.phone}
            </p>
            <p className="text-xs text-slate-400">Issued {dt(invoice.issued_at)}</p>
          </div>
          <div className="text-right">
            <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold uppercase tracking-wide text-slate-600">
              {invoice.status}
            </span>
            <p className="mt-2 text-2xl font-semibold tabular-nums">
              {inr(Number(invoice.total))}
            </p>
            <p className="text-xs text-slate-500">
              Paid {inr(Number(invoice.amount_paid))} · Due {inr(Math.max(due, 0))}
            </p>
          </div>
        </div>

        <div className="mt-6 grid gap-6 lg:grid-cols-3">
          <section className="lg:col-span-2 space-y-6">
            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-4 py-2.5 font-medium">Item</th>
                    <th className="px-4 py-2.5 text-right font-medium">Qty</th>
                    <th className="px-4 py-2.5 text-right font-medium">Rate</th>
                    <th className="px-4 py-2.5 text-right font-medium">Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((it) => (
                    <tr key={it.id} className="border-b border-slate-100 last:border-0">
                      <td className="px-4 py-2.5">{it.description}</td>
                      <td className="px-4 py-2.5 text-right tabular-nums">{Number(it.qty)}</td>
                      <td className="px-4 py-2.5 text-right tabular-nums">
                        {inr(Number(it.unit_price))}
                      </td>
                      <td className="px-4 py-2.5 text-right tabular-nums">
                        {inr(Number(it.line_total))}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="space-y-1 border-t border-slate-200 px-4 py-3 text-sm">
                <Row label="Subtotal" value={inr(Number(invoice.subtotal))} />
                <Row
                  label={`Tax (${Number(invoice.tax_rate)}%)`}
                  value={inr(Number(invoice.tax_amount))}
                />
                <Row label="Total" value={inr(Number(invoice.total))} strong />
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white">
              <h2 className="border-b border-slate-100 px-4 py-3 font-semibold">Payments</h2>
              {payments.length === 0 ? (
                <p className="px-4 py-6 text-sm text-slate-500">No payments recorded.</p>
              ) : (
                <ul className="divide-y divide-slate-100">
                  {payments.map((p) => (
                    <li key={p.id} className="flex items-center justify-between px-4 py-2.5 text-sm">
                      <div>
                        <p className="font-medium capitalize">{p.method.replace("_", " ")}</p>
                        <p className="text-xs text-slate-500">
                          {dt(p.paid_at)}
                          {p.reference ? ` · ${p.reference}` : ""}
                        </p>
                      </div>
                      <p className="tabular-nums font-medium">{inr(Number(p.amount))}</p>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>

          <section>
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <h2 className="font-semibold">Record payment</h2>
              <form action={recordPayment} className="mt-4 space-y-3">
                <input type="hidden" name="invoice_id" value={invoice.id} />
                <label className="block">
                  <span className="mb-1 block text-sm font-medium text-slate-700">Amount</span>
                  <input
                    name="amount"
                    type="number"
                    step="0.01"
                    min="0.01"
                    defaultValue={Math.max(due, 0).toFixed(2)}
                    required
                    className={inputCls}
                  />
                </label>
                <label className="block">
                  <span className="mb-1 block text-sm font-medium text-slate-700">Method</span>
                  <select name="method" defaultValue="cash" className={inputCls}>
                    <option value="cash">Cash</option>
                    <option value="upi">UPI</option>
                    <option value="card">Card</option>
                    <option value="bank_transfer">Bank transfer</option>
                    <option value="other">Other</option>
                  </select>
                </label>
                <label className="block">
                  <span className="mb-1 block text-sm font-medium text-slate-700">Reference</span>
                  <input name="reference" placeholder="UPI ref / receipt no." className={inputCls} />
                </label>
                <button
                  type="submit"
                  className="w-full rounded-lg bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-teal-800"
                >
                  Save payment
                </button>
              </form>
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}

const inputCls =
  "w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20";

function Row({
  label,
  value,
  strong,
}: {
  label: string;
  value: string;
  strong?: boolean;
}) {
  return (
    <div className={`flex justify-between ${strong ? "font-semibold" : "text-slate-600"}`}>
      <span>{label}</span>
      <span className="tabular-nums">{value}</span>
    </div>
  );
}
