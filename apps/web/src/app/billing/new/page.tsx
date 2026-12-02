import Link from "next/link";
import type { Metadata } from "next";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { AppShell, PageHeader } from "@/components/app-shell";
import { IconChevronLeft, IconReceipt } from "@/components/icons";
import { requireClinic } from "@/lib/clinic";

export const metadata: Metadata = { title: "New invoice — ClinicDesk" };

const ERRORS: Record<string, string> = {
  patient: "Choose a patient for this invoice.",
  items: "Add at least one line with a description and price.",
  save: "Could not save the invoice. Please try again.",
};

async function createInvoice(formData: FormData) {
  "use server";
  const { supabase, user, membership } = await requireClinic();
  const clinicId = membership.clinic_id;

  const patientId = String(formData.get("patient_id") ?? "");
  const taxRate = Number(formData.get("tax_rate") ?? 0);

  const lines: { description: string; qty: number; price: number }[] = [];
  for (const n of [1, 2, 3]) {
    const description = String(formData.get(`description_${n}`) ?? "").trim();
    const qty = Number(formData.get(`qty_${n}`) ?? 1);
    const price = Number(formData.get(`price_${n}`) ?? 0);
    if (description && qty > 0 && price >= 0) {
      lines.push({ description, qty, price });
    }
  }

  if (!patientId) redirect("/billing/new?error=patient");
  if (lines.length === 0) redirect("/billing/new?error=items");

  const subtotal = lines.reduce((s, l) => s + l.qty * l.price, 0);
  const taxAmount = Math.round(subtotal * taxRate) / 100;
  const total = Math.round((subtotal + taxAmount) * 100) / 100;

  const { data: invoiceNo, error: noError } = await supabase.rpc(
    "next_invoice_no",
    { p_clinic: clinicId },
  );
  if (noError || !invoiceNo) redirect("/billing/new?error=save");

  const { data: invoice, error } = await supabase
    .from("invoices")
    .insert({
      clinic_id: clinicId,
      patient_id: patientId,
      invoice_no: invoiceNo,
      subtotal,
      tax_rate: taxRate,
      tax_amount: taxAmount,
      total,
      created_by: user.id,
    })
    .select("id")
    .single();

  if (error || !invoice) redirect("/billing/new?error=save");

  const { error: itemsError } = await supabase.from("invoice_items").insert(
    lines.map((l, i) => ({
      invoice_id: invoice.id,
      clinic_id: clinicId,
      position: i,
      description: l.description,
      qty: l.qty,
      unit_price: l.price,
    })),
  );

  if (itemsError) redirect("/billing/new?error=save");

  revalidatePath("/billing");
  revalidatePath("/dashboard");
  redirect(`/billing/${invoice.id}`);
}

export default async function NewInvoicePage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; patient?: string }>;
}) {
  const { error, patient: prefillId } = await searchParams;
  const { supabase, user, membership } = await requireClinic();

  const { data: patientData } = await supabase
    .from("patients")
    .select("id, full_name, phone")
    .eq("clinic_id", membership.clinic_id)
    .order("full_name")
    .limit(300);

  const patients =
    (patientData as { id: string; full_name: string; phone: string | null }[] | null) ??
    [];

  let prefillPatient = patients.find((p) => p.id === prefillId) ?? null;
  if (prefillId && !prefillPatient) {
    const { data } = await supabase
      .from("patients")
      .select("id, full_name, phone")
      .eq("clinic_id", membership.clinic_id)
      .eq("id", prefillId)
      .maybeSingle();
    prefillPatient =
      (data as { id: string; full_name: string; phone: string | null } | null) ?? null;
  }
  const patientOptions = prefillPatient
    ? [prefillPatient, ...patients.filter((p) => p.id !== prefillPatient!.id)]
    : patients;

  const message = error ? (ERRORS[error] ?? ERRORS.save) : null;

  return (
    <AppShell
      clinicName={membership.clinics?.name ?? "Clinic"}
      userEmail={user.email ?? ""}
      role={membership.role}
      active="/billing"
    >
      <PageHeader
        eyebrow="Billing"
        title="New invoice"
        subtitle="Bill a patient's visit in a few seconds."
        actions={
          <Link href="/billing" className="btn-secondary">
            <IconChevronLeft className="size-3.5" />
            All invoices
          </Link>
        }
      />

      <form action={createInvoice} className="grid gap-6 lg:grid-cols-3">
        <div className="card space-y-6 p-6 lg:col-span-2">
          {message && (
            <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">
              {message}
            </p>
          )}

          <div>
            <label htmlFor="patient_id" className="label">
              Patient
            </label>
            <select
              id="patient_id"
              name="patient_id"
              required
              className="input"
              defaultValue={prefillPatient?.id ?? ""}
            >
              <option value="">Select a patient…</option>
              {patientOptions.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.full_name}
                  {p.phone ? ` · ${p.phone}` : ""}
                </option>
              ))}
            </select>
            {patients.length === 0 && (
              <p className="mt-2 text-xs text-slate-500">
                No patients yet.{" "}
                <Link href="/patients/new" className="font-medium text-brand-700 hover:underline">
                  Add one first
                </Link>
                .
              </p>
            )}
          </div>

          <div>
            <div className="mb-2 flex items-center justify-between">
              <span className="label mb-0">Line items</span>
              <span className="text-xs text-slate-400">Amounts in ₹</span>
            </div>
            <div className="space-y-3">
              {[1, 2, 3].map((n) => (
                <div key={n} className="grid grid-cols-[1fr_72px_96px] gap-2">
                  <input
                    name={`description_${n}`}
                    placeholder={n === 1 ? "Consultation" : "Description"}
                    className="input"
                  />
                  <input
                    name={`qty_${n}`}
                    type="number"
                    step="0.01"
                    min="0.01"
                    defaultValue="1"
                    className="input text-right"
                    aria-label={`Quantity ${n}`}
                  />
                  <input
                    name={`price_${n}`}
                    type="number"
                    step="0.01"
                    min="0"
                    placeholder="0.00"
                    className="input text-right"
                    aria-label={`Rate ${n}`}
                  />
                </div>
              ))}
            </div>
          </div>

          <div className="max-w-[220px]">
            <label htmlFor="tax_rate" className="label">
              GST
            </label>
            <select id="tax_rate" name="tax_rate" defaultValue="0" className="input">
              <option value="0">No tax</option>
              <option value="5">5%</option>
              <option value="12">12%</option>
              <option value="18">18%</option>
            </select>
          </div>
        </div>

        <aside className="space-y-4">
          <div className="card p-6">
            <div className="mb-3 flex items-center gap-2 text-brand-700">
              <IconReceipt className="size-4" />
              <h2 className="text-sm font-semibold">How billing works</h2>
            </div>
            <ol className="space-y-2.5 text-[13px] leading-relaxed text-slate-600">
              <li>
                <span className="font-medium text-slate-800">1.</span> Pick the patient and
                add what they were charged.
              </li>
              <li>
                <span className="font-medium text-slate-800">2.</span> The invoice number is
                generated automatically for your clinic.
              </li>
              <li>
                <span className="font-medium text-slate-800">3.</span> Record part or full
                payments from the invoice page.
              </li>
            </ol>
          </div>

          <button type="submit" className="btn-primary w-full">
            Create invoice
          </button>
          <Link href="/billing" className="btn-secondary w-full">
            Cancel
          </Link>
        </aside>
      </form>
    </AppShell>
  );
}
