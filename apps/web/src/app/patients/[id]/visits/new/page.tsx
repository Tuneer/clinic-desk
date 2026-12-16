import Link from "next/link";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { AppShell } from "@/components/app-shell";
import { IconChevronLeft } from "@/components/icons";
import { requireClinic } from "@/lib/clinic";

export const metadata: Metadata = { title: "New visit — ClinicDesk" };

const IST_OFFSET = "+05:30";
const RX_ROWS = 6;

function istNowLocal() {
  return new Date(Date.now() + 5.5 * 3600_000).toISOString().slice(0, 16);
}

async function createVisit(formData: FormData) {
  "use server";
  const { supabase, user, membership } = await requireClinic();

  const patientId = String(formData.get("patient_id") ?? "");
  const appointmentRaw = String(formData.get("appointment_id") ?? "");
  const appointmentId = /^[0-9a-f-]{36}$/i.test(appointmentRaw) ? appointmentRaw : null;

  const visitedRaw = String(formData.get("visited_at") ?? "").trim();
  const visitedAt = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(visitedRaw)
    ? new Date(`${visitedRaw}:00${IST_OFFSET}`)
    : new Date();
  const followRaw = String(formData.get("follow_up_date") ?? "").trim();
  const followUp = /^\d{4}-\d{2}-\d{2}$/.test(followRaw) ? followRaw : null;

  const chiefComplaint = String(formData.get("chief_complaint") ?? "").trim() || null;
  const examination = String(formData.get("examination") ?? "").trim() || null;
  const diagnosis = String(formData.get("diagnosis") ?? "").trim() || null;
  const advice = String(formData.get("advice") ?? "").trim() || null;

  const items: {
    drug_name: string;
    dosage: string | null;
    frequency: string | null;
    duration_days: number | null;
    instructions: string | null;
  }[] = [];
  for (let i = 0; i < RX_ROWS; i++) {
    const drug = String(formData.get(`drug_name_${i}`) ?? "").trim();
    if (!drug) continue;
    const daysRaw = Number(formData.get(`duration_days_${i}`) ?? "");
    const days =
      Number.isFinite(daysRaw) && daysRaw >= 1 && daysRaw <= 365
        ? Math.round(daysRaw)
        : null;
    items.push({
      drug_name: drug,
      dosage: String(formData.get(`dosage_${i}`) ?? "").trim() || null,
      frequency: String(formData.get(`frequency_${i}`) ?? "").trim() || null,
      duration_days: days,
      instructions: String(formData.get(`instructions_${i}`) ?? "").trim() || null,
    });
  }

  if (!patientId) redirect("/patients");
  if (!chiefComplaint && !diagnosis && items.length === 0) {
    redirect(`/patients/${patientId}/visits/new?error=missing`);
  }

  const { data: visit, error } = await supabase
    .from("visits")
    .insert({
      clinic_id: membership.clinic_id,
      patient_id: patientId,
      appointment_id: appointmentId,
      doctor_id: user.id,
      visited_at: visitedAt.toISOString(),
      chief_complaint: chiefComplaint,
      examination,
      diagnosis,
      advice,
      follow_up_date: followUp,
    })
    .select("id")
    .single();
  if (error || !visit) {
    redirect(`/patients/${patientId}/visits/new?error=save`);
  }

  if (items.length > 0) {
    const { error: rxError } = await supabase.from("prescription_items").insert(
      items.map((item, position) => ({
        visit_id: visit.id,
        clinic_id: membership.clinic_id,
        position,
        ...item,
      })),
    );
    if (rxError) redirect(`/patients/${patientId}/visits/new?error=save`);
  }

  if (appointmentId) {
    await supabase
      .from("appointments")
      .update({ status: "completed" })
      .eq("id", appointmentId)
      .eq("clinic_id", membership.clinic_id);
    revalidatePath("/appointments");
  }

  revalidatePath(`/patients/${patientId}`);
  redirect(`/visits/${visit.id}`);
}

export default async function NewVisitPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ appointment?: string; error?: string }>;
}) {
  const { id } = await params;
  const query = await searchParams;
  const { supabase, user, membership } = await requireClinic();

  const { data: patientData } = await supabase
    .from("patients")
    .select("id, full_name, phone")
    .eq("id", id)
    .eq("clinic_id", membership.clinic_id)
    .maybeSingle();
  if (!patientData) notFound();
  const patient = patientData as { id: string; full_name: string; phone: string };

  let appointment: { id: string; scheduled_at: string; reason: string | null } | null = null;
  if (query.appointment && /^[0-9a-f-]{36}$/i.test(query.appointment)) {
    const { data } = await supabase
      .from("appointments")
      .select("id, scheduled_at, reason")
      .eq("id", query.appointment)
      .eq("clinic_id", membership.clinic_id)
      .eq("patient_id", id)
      .maybeSingle();
    const found = data as { id: string; scheduled_at: string; reason: string | null } | null;
    appointment = found ?? null;
  }

  const apptLabel = appointment
    ? new Intl.DateTimeFormat("en-IN", {
        weekday: "short",
        day: "numeric",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
        hour12: true,
        timeZone: "Asia/Kolkata",
      }).format(new Date(appointment.scheduled_at))
    : null;

  return (
    <AppShell
      clinicName={membership.clinics?.name ?? "Clinic"}
      userEmail={user.email ?? ""}
      role={membership.role}
      active="/patients"
    >
      <Link
        href={`/patients/${patient.id}?tab=visits`}
        className="mb-5 inline-flex items-center gap-1 text-sm font-medium text-slate-500 transition hover:text-slate-900"
      >
        <IconChevronLeft className="size-4" />
        {patient.full_name}
      </Link>

      <div className="mb-6">
        <p className="eyebrow mb-1">Consultation</p>
        <h1 className="text-[26px] font-semibold leading-tight tracking-[-0.02em]">
          Record visit
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          {patient.full_name} · {patient.phone}
          {apptLabel ? ` · Appointment ${apptLabel}` : ""}
          {appointment?.reason ? ` · ${appointment.reason}` : ""}
        </p>
      </div>

      {query.error ? (
        <p className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-700">
          {query.error === "missing"
            ? "Add at least a chief complaint, a diagnosis or one medicine."
            : "Could not save the visit. Try again."}
        </p>
      ) : null}

      <form action={createVisit} className="space-y-6">
        <input type="hidden" name="patient_id" value={patient.id} />
        {appointment ? (
          <input type="hidden" name="appointment_id" value={appointment.id} />
        ) : null}

        <section className="card p-6">
          <div className="mb-5 flex items-center justify-between gap-4">
            <div>
              <h2 className="text-sm font-semibold">Visit notes</h2>
              <p className="mt-0.5 text-xs text-slate-500">
                What the patient came in with and what you found.
              </p>
            </div>
            <label className="block">
              <span className="label mb-1 text-xs">Seen at</span>
              <input
                type="datetime-local"
                name="visited_at"
                defaultValue={istNowLocal()}
                className="input w-[200px] py-2"
              />
            </label>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block sm:col-span-2">
              <span className="label">Chief complaint</span>
              <textarea
                name="chief_complaint"
                rows={2}
                autoFocus
                placeholder="Fever for 2 days, mild cough…"
                className="input resize-none"
              />
            </label>
            <label className="block sm:col-span-2">
              <span className="label">Examination / vitals</span>
              <textarea
                name="examination"
                rows={2}
                placeholder="Temp 100.4°F, BP 120/80, chest clear…"
                className="input resize-none"
              />
            </label>
            <label className="block">
              <span className="label">Diagnosis</span>
              <textarea
                name="diagnosis"
                rows={2}
                placeholder="Acute viral fever"
                className="input resize-none"
              />
            </label>
            <label className="block">
              <span className="label">Advice</span>
              <textarea
                name="advice"
                rows={2}
                placeholder="Rest, plenty of fluids…"
                className="input resize-none"
              />
            </label>
            <label className="block">
              <span className="label">Follow-up date</span>
              <input type="date" name="follow_up_date" className="input" />
            </label>
          </div>
        </section>

        <section className="card p-6">
          <div className="mb-4">
            <h2 className="text-sm font-semibold">Prescription</h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Fill only the rows you need — empty rows are ignored.
            </p>
          </div>

          <div className="hidden gap-2 pb-2 text-[11px] font-semibold uppercase tracking-wide text-slate-400 sm:grid sm:grid-cols-12">
            <span className="sm:col-span-3">Medicine</span>
            <span className="sm:col-span-2">Dosage</span>
            <span className="sm:col-span-2">Frequency</span>
            <span className="sm:col-span-1">Days</span>
            <span className="sm:col-span-4">Instructions</span>
          </div>

          <div className="space-y-2.5">
            {Array.from({ length: RX_ROWS }, (_, i) => (
              <div key={i} className="grid gap-2 sm:grid-cols-12">
                <input
                  name={`drug_name_${i}`}
                  placeholder={i === 0 ? "Paracetamol 650" : "Medicine"}
                  aria-label={`Medicine ${i + 1}`}
                  className="input py-2 sm:col-span-3"
                />
                <input
                  name={`dosage_${i}`}
                  placeholder="500 mg"
                  aria-label={`Dosage ${i + 1}`}
                  className="input py-2 sm:col-span-2"
                />
                <input
                  name={`frequency_${i}`}
                  placeholder="1-1-1 after food"
                  aria-label={`Frequency ${i + 1}`}
                  className="input py-2 sm:col-span-2"
                />
                <input
                  name={`duration_days_${i}`}
                  type="number"
                  min={1}
                  max={365}
                  placeholder="5"
                  aria-label={`Duration in days ${i + 1}`}
                  className="input py-2 sm:col-span-1"
                />
                <input
                  name={`instructions_${i}`}
                  placeholder="After food"
                  aria-label={`Instructions ${i + 1}`}
                  className="input py-2 sm:col-span-4"
                />
              </div>
            ))}
          </div>
        </section>

        <div className="flex items-center justify-end gap-2">
          <Link href={`/patients/${patient.id}?tab=visits`} className="btn-secondary">
            Cancel
          </Link>
          <button type="submit" className="btn-primary">
            Save visit
          </button>
        </div>
      </form>
    </AppShell>
  );
}
