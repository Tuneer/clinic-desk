import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { AppHeader } from "@/components/app-header";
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
    maximumFractionDigits: 2,
  }).format(v);

const STATUS_STYLES: Record<string, string> = {
  draft: "bg-slate-100 text-slate-600",
  unpaid: "bg-amber-50 text-amber-800",
  partial: "bg-sky-50 text-sky-800",
  paid: "bg-teal-50 text-teal-800",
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

async function createInvoice(formData: FormData) {
  "use server";
  const { supabase, user, membership } = await requireClinic();

  const patientId = String(formData.get("patient_id") ?? "");
  if (!patientId) redirect("/billing?error=patient");

  const descriptions = formData.getAll("item_desc").map((v) => String(v).trim());
  const qtys = formData.getAll("item_qty").map((v) => Number(v));
  const prices = formData.getAll("item_price").map((v) => Number(v));

  const items = descriptions
    .map((description, i) => ({
      description,
      qty: qtys[i] || 0,
      unit_price: prices[i] || 0,
      kind: "consultation" as const,
    }))
    .filter((i) => i.description.length > 0 && i.qty > 0);

  if (items.length === 0) redirect("/billing?error=items");

  const subtotal = items.reduce((s, i) => s + i.qty * i.unit_price, 0);
  const taxRate = Math.min(Math.max(Number(formData.get("tax_rate") ?? 0), 0), 100);
  const taxAmount = Math.round(subtotal * taxRate) / 100;
  const total = subtotal + taxAmount;

  const { data: invoiceNo, error: numError } = await supabase.rpc(
    "next_invoice_no",
    { p_clinic: membership.clinic_id },
  );
  if (numError || !invoiceNo) redirect("/billing?error=save");

  const { data: invoice, error } = await supabase
    .from("invoices")
    .insert({
      clinic_id: membership.clinic_id,
      patient_id: patientId,
      invoice_no: invoiceNo as string,
      subtotal,
      tax_rate: taxRate,
      tax_amount: taxAmount,
      total,
      created_by: user.id,
    })
    .select("id")
    .single();
  if (error || !invoice) redirect("/billing?error=save");

  const { error: itemError } = await supabase.from("invoice_items").insert(
    items.map((item, position) => ({
      invoice_id: invoice.id,
      clinic_id: membership.clinic_id,
      position,
      kind: item.kind,
      description: item.description,
      qty: item.qty,
      unit_price: item.unit_price,
    })),
  );
  if (itemError) redirect(`/billing?error=save`);

  revalidatePath("/billing");
  redirect(`/billing/${invoice.id}`);
}

export default async function BillingPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const params = await searchParams;
  const { supabase, membership } = await requireClinic();
  const clinicName = membership.clinics?.name ?? "Clinic";
  const clinicId = membership.clinic_id;

  const dayStart = istMidnight();

  const [{ data: invData }, { data: payToday }, { data: openData }, { data: patients }] =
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
      supabase
        .from("patients")
        .select("id, full_name, phone")
        .eq("clinic_id", clinicId)
        .is("archived_at", null)
        .order("full_name")
        .limit(300),
    ]);

  const invoices = (invData as unknown as InvoiceRow[] | null) ?? [];
  const collected = ((payToday ?? []) as { amount: string }[]).reduce(
    (s, p) => s + Number(p.amount),
    0,
  );
  const outstanding = ((openData ?? []) as { total: string; amount_paid: string }[]).reduce(
    (s, i) => s + (Number(i.total) - Number(i.amount_paid)),
    0,
  );
  const patientList =
    (patients as { id: string; full_name: string; phone: string }[] | null) ?? [];

  return (
    <div className="min-h-dvh">
      <AppHeader clinicName={clinicName} active="/billing" />
      <main className="mx-auto max-w-5xl px-6 py-8">
        <div className="mb-6">
          <h1 className="text-2xl font-semibold tracking-tight">Billing</h1>
          <p className="mt-1 text-sm text-slate-500">
            Invoices, collections and dues
          </p>
        </div>

        <div className="mb-6 grid gap-4 sm:grid-cols-3">
          <Kpi label="Collected today" value={inr(collected)} />
          <Kpi label="Outstanding" value={inr(outstanding)} />
          <Kpi label="Invoices" value={String(invoices.length)} />
        </div>

        {params.error ? (
          <p className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-700">
            {params.error === "patient"
              ? "Choose a patient."
              : params.error === "items"
                ? "Add at least one line item with a description and quantity."
                : "Could not save the invoice. Try again."}
          </p>
        ) : null}

        <div className="grid gap-6 lg:grid-cols-3">
          <section className="lg:col-span-2">
            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
              {invoices.length === 0 ? (
                <p className="p-8 text-center text-sm text-slate-500">
                  No invoices yet.
                </p>
              ) : (
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                    <tr>
                      <th className="px-4 py-2.5 font-medium">Invoice</th>
                      <th className="px-4 py-2.5 font-medium">Patient</th>
                      <th className="px-4 py-2.5 text-right font-medium">Total</th>
                      <th className="px-4 py-2.5 text-right font-medium">Due</th>
                      <th className="px-4 py-2.5 font-medium">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {invoices.map((inv) => {
                      const due = Number(inv.total) - Number(inv.amount_paid);
                      return (
                        <tr
                          key={inv.id}
                          className="border-b border-slate-100 last:border-0"
                        >
                          <td className="px-4 py-3">
                            <a
                              href={`/billing/${inv.id}`}
                              className="font-medium text-teal-700 hover:underline"
                            >
                              {inv.invoice_no}
                            </a>
                            <p className="text-xs text-slate-500">
                              {new Date(inv.issued_at).toLocaleDateString("en-IN", {
                                day: "2-digit",
                                month: "short",
                                timeZone: "Asia/Kolkata",
                              })}
                            </p>
                          </td>
                          <td className="px-4 py-3">{inv.patients?.full_name ?? "—"}</td>
                          <td className="px-4 py-3 text-right tabular-nums">
                            {inr(Number(inv.total))}
                          </td>
                          <td className="px-4 py-3 text-right tabular-nums">
                            {inr(Math.max(due, 0))}
                          </td>
                          <td className="px-4 py-3">
                            <span
                              className={`rounded-full px-2 py-0.5 text-xs font-medium ${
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
          </section>

          <section>
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <h2 className="font-semibold">New invoice</h2>
              {patientList.length === 0 ? (
                <p className="mt-3 text-sm text-slate-500">Add a patient first.</p>
              ) : (
                <form action={createInvoice} className="mt-4 space-y-3">
                  <label className="block">
                    <span className="mb-1 block text-sm font-medium text-slate-700">
                      Patient <span className="text-red-500">*</span>
                    </span>
                    <select name="patient_id" required defaultValue="" className={inputCls}>
                      <option value="" disabled>
                        Select patient
                      </option>
                      {patientList.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.full_name} · {p.phone}
                        </option>
                      ))}
                    </select>
                  </label>

                  {[0, 1, 2].map((i) => (
                    <div key={i} className="grid grid-cols-[1fr_56px_80px] gap-2">
                      <input
                        name="item_desc"
                        placeholder={i === 0 ? "Consultation" : "Item"}
                        className={inputCls}
                      />
                      <input
                        name="item_qty"
                        type="number"
                        step="1"
                        min="0"
                        defaultValue={i === 0 ? "1" : ""}
                        placeholder="Qty"
                        className={inputCls}
                      />
                      <input
                        name="item_price"
                        type="number"
                        step="0.01"
                        min="0"
                        placeholder="₹"
                        className={inputCls}
                      />
                    </div>
                  ))}

                  <label className="block">
                    <span className="mb-1 block text-sm font-medium text-slate-700">
                      Tax %
                    </span>
                    <input
                      name="tax_rate"
                      type="number"
                      step="0.5"
                      min="0"
                      max="100"
                      defaultValue="0"
                      className={inputCls}
                    />
                  </label>

                  <button
                    type="submit"
                    className="w-full rounded-lg bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-teal-800"
                  >
                    Create invoice
                  </button>
                </form>
              )}
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}

const inputCls =
  "w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20";

function Kpi({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5">
      <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
        {label}
      </p>
      <p className="mt-1 text-xl font-semibold tabular-nums">{value}</p>
    </div>
  );
}
