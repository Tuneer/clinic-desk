import Link from "next/link";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { PageHeader } from "@/components/app-shell";
import { IconChevronLeft, IconCheck } from "@/components/icons";
import { PrintButton } from "@/components/print-button";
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

const METHOD_LABELS: Record<string, string> = {
  cash: "Cash",
  upi: "UPI",
  card: "Card",
  bank_transfer: "Bank transfer",
  other: "Other",
};

const STATUS_STYLES: Record<string, string> = {
  draft: "bg-slate-100 text-slate-600",
  unpaid: "bg-amber-50 text-amber-800",
  partial: "bg-sky-50 text-sky-700",
  paid: "bg-brand-50 text-brand-800",
  void: "bg-red-50 text-red-700",
};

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
    supabase
      .from("payments")
      .select("amount")
      .eq("invoice_id", invoiceId)
      .eq("clinic_id", membership.clinic_id),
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
  revalidatePath("/dashboard");
  redirect(`/billing/${invoiceId}`);
}

export default async function InvoicePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const { supabase, user, membership } = await requireClinic();

  const [{ data: invoiceData }, { data: itemData }, { data: paymentData }] =
    await Promise.all([
      supabase
        .from("invoices")
        .select(
          "id, invoice_no, status, subtotal, tax_rate, tax_amount, total, amount_paid, issued_at, patients!invoices_patient_id_fkey(full_name, phone)",
        )
        .eq("id", id)
        .eq("clinic_id", membership.clinic_id)
        .maybeSingle(),
      supabase
        .from("invoice_items")
        .select("id, description, qty, unit_price, line_total")
        .eq("invoice_id", id)
        .eq("clinic_id", membership.clinic_id)
        .order("position"),
      supabase
        .from("payments")
        .select("id, amount, method, reference, paid_at")
        .eq("invoice_id", id)
        .eq("clinic_id", membership.clinic_id)
        .order("paid_at", { ascending: false }),
    ]);

  if (!invoiceData) notFound();
  const invoice = invoiceData as unknown as Invoice;

  const items = (itemData as Item[] | null) ?? [];
  const payments = (paymentData as Payment[] | null) ?? [];
  const due = Math.max(Number(invoice.total) - Number(invoice.amount_paid), 0);
  const clinic = membership.clinics;

  return (
    <>
      <div className="print:hidden">
        <PageHeader
          eyebrow="Invoice"
          title={invoice.invoice_no}
          subtitle={`${invoice.patients?.full_name ?? "Patient"}${
            invoice.patients?.phone ? ` · ${invoice.patients.phone}` : ""
          } · Issued ${dt(invoice.issued_at)}`}
          actions={
            <>
              <span
                className={`chip capitalize ${
                  STATUS_STYLES[invoice.status] ?? "bg-slate-100 text-slate-600"
                }`}
              >
                {invoice.status}
              </span>
              <PrintButton />
              <Link href="/billing" className="btn-secondary">
                <IconChevronLeft className="size-3.5" />
                All invoices
              </Link>
            </>
          }
        />
      </div>

      <div className="mb-6 hidden border-b-2 border-slate-800 pb-4 print:block">
        <div className="flex items-start justify-between gap-6">
          <div>
            <p className="text-xl font-bold tracking-tight text-slate-900">
              {clinic?.name ?? "Clinic"}
            </p>
            {clinic?.address ? (
              <p className="mt-1 whitespace-pre-line text-xs text-slate-600">
                {clinic.address}
              </p>
            ) : null}
            <p className="mt-1 text-xs text-slate-600">
              {clinic?.phone ? `Phone: ${clinic.phone}` : ""}
              {clinic?.gstin ? `${clinic.phone ? " · " : ""}GSTIN: ${clinic.gstin}` : ""}
            </p>
          </div>
          <div className="text-right">
            <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-500">
              Invoice
            </p>
            <p className="text-lg font-semibold text-slate-900">{invoice.invoice_no}</p>
            <p className="text-xs text-slate-600">Issued {dt(invoice.issued_at)}</p>
          </div>
        </div>
        <p className="mt-3 text-xs text-slate-600">
          Billed to:{" "}
          <span className="font-semibold text-slate-900">
            {invoice.patients?.full_name ?? "Patient"}
          </span>
          {invoice.patients?.phone ? ` · ${invoice.patients.phone}` : ""}
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <div className="card overflow-hidden">
            <table className="w-full">
              <thead className="border-b border-slate-100 bg-slate-50/60">
                <tr>
                  <th className="th">Item</th>
                  <th className="th text-right">Qty</th>
                  <th className="th text-right">Rate</th>
                  <th className="th text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((it) => (
                  <tr key={it.id}>
                    <td className="td">{it.description}</td>
                    <td className="td text-right tabular-nums">{Number(it.qty)}</td>
                    <td className="td text-right tabular-nums">
                      {inr(Number(it.unit_price))}
                    </td>
                    <td className="td text-right tabular-nums">
                      {inr(Number(it.line_total))}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <dl className="space-y-1.5 border-t border-slate-100 px-4 py-4 text-sm">
              <Row label="Subtotal" value={inr(Number(invoice.subtotal))} />
              <Row
                label={`Tax (${Number(invoice.tax_rate)}%)`}
                value={inr(Number(invoice.tax_amount))}
              />
              <div className="mt-2 flex items-center justify-between border-t border-dashed border-slate-200 pt-2.5 text-[15px] font-semibold">
                <dt>Total</dt>
                <dd className="tabular-nums">{inr(Number(invoice.total))}</dd>
              </div>
              <Row label="Paid" value={`− ${inr(Number(invoice.amount_paid))}`} />
              <div className="flex items-center justify-between font-semibold text-brand-800">
                <dt>Due</dt>
                <dd className="tabular-nums">{inr(due)}</dd>
              </div>
            </dl>
          </div>

          <div className="card overflow-hidden">
            <h2 className="border-b border-slate-100 px-5 py-3.5 text-sm font-semibold">
              Payments
            </h2>
            {payments.length === 0 ? (
              <p className="px-5 py-8 text-sm text-slate-500">
                No payments recorded yet.
              </p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {payments.map((p) => (
                  <li
                    key={p.id}
                    className="flex items-center justify-between gap-4 px-5 py-3"
                  >
                    <div>
                      <p className="text-sm font-medium">{METHOD_LABELS[p.method] ?? p.method}</p>
                      <p className="text-xs text-slate-500">
                        {dt(p.paid_at)}
                        {p.reference ? ` · ${p.reference}` : ""}
                      </p>
                    </div>
                    <p className="text-sm font-medium tabular-nums">
                      {inr(Number(p.amount))}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        <aside className="print:hidden">
          {due <= 0 ? (
            <div className="card p-6 text-center">
              <div className="mx-auto grid size-11 place-items-center rounded-full bg-brand-50 text-brand-700">
                <IconCheck className="size-5" />
              </div>
              <p className="mt-3 text-sm font-semibold">Invoice settled</p>
              <p className="mt-1 text-sm text-slate-500">
                {inr(Number(invoice.amount_paid))} collected in full.
              </p>
            </div>
          ) : (
            <div className="card p-6">
              <h2 className="text-sm font-semibold">Record payment</h2>
              <p className="mt-1 text-xs text-slate-500">
                {inr(due)} due on this invoice
              </p>
              <form action={recordPayment} className="mt-4 space-y-3.5">
                <input type="hidden" name="invoice_id" value={invoice.id} />
                <label className="block">
                  <span className="label">Amount</span>
                  <input
                    name="amount"
                    type="number"
                    step="0.01"
                    min="0.01"
                    defaultValue={due.toFixed(2)}
                    required
                    className="input"
                  />
                </label>
                <label className="block">
                  <span className="label">Method</span>
                  <select name="method" defaultValue="cash" className="input">
                    <option value="cash">Cash</option>
                    <option value="upi">UPI</option>
                    <option value="card">Card</option>
                    <option value="bank_transfer">Bank transfer</option>
                    <option value="other">Other</option>
                  </select>
                </label>
                <label className="block">
                  <span className="label">Reference</span>
                  <input
                    name="reference"
                    placeholder="UPI ref / receipt no."
                    className="input"
                  />
                </label>
                <button type="submit" className="btn-primary w-full">
                  Save payment
                </button>
              </form>
            </div>
          )}
        </aside>
      </div>
    </>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between text-slate-500">
      <dt>{label}</dt>
      <dd className="tabular-nums">{value}</dd>
    </div>
  );
}
