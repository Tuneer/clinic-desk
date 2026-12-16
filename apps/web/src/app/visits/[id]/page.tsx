import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AppShell } from "@/components/app-shell";
import { IconChevronLeft, IconPlus } from "@/components/icons";
import { PrintButton } from "@/components/print-button";
import { requireClinic } from "@/lib/clinic";

export const metadata: Metadata = { title: "Visit — ClinicDesk" };

const dateFmt = new Intl.DateTimeFormat("en-IN", {
  day: "2-digit",
  month: "short",
  year: "numeric",
  timeZone: "Asia/Kolkata",
});
const timeFmt = new Intl.DateTimeFormat("en-IN", {
  hour: "2-digit",
  minute: "2-digit",
  hour12: true,
  timeZone: "Asia/Kolkata",
});
const longDateFmt = new Intl.DateTimeFormat("en-IN", {
  day: "2-digit",
  month: "short",
  year: "numeric",
  timeZone: "Asia/Kolkata",
});

type Visit = {
  id: string;
  patient_id: string;
  visited_at: string;
  chief_complaint: string | null;
  examination: string | null;
  diagnosis: string | null;
  advice: string | null;
  follow_up_date: string | null;
  doctor: { full_name: string } | null;
  patients: {
    id: string;
    full_name: string;
    phone: string;
    gender: string | null;
    dob: string | null;
  } | null;
};

type RxItem = {
  id: string;
  drug_name: string;
  dosage: string | null;
  frequency: string | null;
  duration_days: number | null;
  instructions: string | null;
};

function ageOf(dob: string | null) {
  if (!dob) return null;
  const birth = new Date(`${dob}T00:00:00`);
  const now = new Date();
  let age = now.getFullYear() - birth.getFullYear();
  const beforeBirthday =
    now.getMonth() < birth.getMonth() ||
    (now.getMonth() === birth.getMonth() && now.getDate() < birth.getDate());
  if (beforeBirthday) age -= 1;
  return age >= 0 ? age : null;
}

export default async function VisitPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const { supabase, user, membership } = await requireClinic();

  const { data: visitData } = await supabase
    .from("visits")
    .select(
      "id, patient_id, visited_at, chief_complaint, examination, diagnosis, advice, follow_up_date, doctor:profiles!visits_doctor_id_fkey(full_name), patients(id, full_name, phone, gender, dob)",
    )
    .eq("id", id)
    .eq("clinic_id", membership.clinic_id)
    .maybeSingle();
  if (!visitData) notFound();
  const visit = visitData as unknown as Visit;

  const { data: rxData } = await supabase
    .from("prescription_items")
    .select("id, drug_name, dosage, frequency, duration_days, instructions")
    .eq("visit_id", id)
    .eq("clinic_id", membership.clinic_id)
    .order("position");
  const rx = (rxData as RxItem[] | null) ?? [];

  const clinic = membership.clinics;
  const patient = visit.patients;
  const age = ageOf(patient?.dob ?? null);
  const doctorName = visit.doctor?.full_name || "Doctor";
  const patientMeta = [
    patient?.gender ? `${patient.gender[0].toUpperCase()}${patient.gender.slice(1)}` : null,
    age !== null ? `${age} yrs` : null,
    patient?.phone,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <AppShell
      clinicName={clinic?.name ?? "Clinic"}
      userEmail={user.email ?? ""}
      role={membership.role}
      active="/patients"
    >
      <div className="print:hidden">
        <Link
          href={`/patients/${visit.patient_id}?tab=visits`}
          className="mb-4 inline-flex items-center gap-1 text-sm font-medium text-slate-500 transition hover:text-slate-900"
        >
          <IconChevronLeft className="size-4" />
          {patient?.full_name ?? "Patient"}
        </Link>
        <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="eyebrow mb-1">Visit summary</p>
            <h1 className="text-[26px] font-semibold leading-tight tracking-[-0.02em]">
              {patient?.full_name ?? "Patient"}
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              {dateFmt.format(new Date(visit.visited_at))} ·{" "}
              {timeFmt.format(new Date(visit.visited_at))} · {doctorName}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <PrintButton label="Print prescription" />
            <Link
              href={`/billing/new?patient=${visit.patient_id}`}
              className="btn-primary"
            >
              <IconPlus className="size-3.5" />
              Invoice
            </Link>
          </div>
        </div>
      </div>

      <div className="hidden border-b-2 border-slate-800 pb-4 print:block">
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
              Visit &amp; prescription
            </p>
            <p className="text-sm font-semibold text-slate-900">
              {dateFmt.format(new Date(visit.visited_at))}{" "}
              {timeFmt.format(new Date(visit.visited_at))}
            </p>
            <p className="text-xs text-slate-600">{doctorName}</p>
          </div>
        </div>
        <div className="mt-3 flex items-baseline justify-between text-xs text-slate-600">
          <p>
            Patient:{" "}
            <span className="font-semibold text-slate-900">
              {patient?.full_name ?? "—"}
            </span>
            {patientMeta ? ` · ${patientMeta}` : ""}
          </p>
        </div>
      </div>

      <div className="mt-6 space-y-6 print:mt-4">
        <section className="card p-6">
          <h2 className="text-sm font-semibold">Consultation notes</h2>
          <div className="mt-4 grid gap-5 sm:grid-cols-2">
            <Note label="Chief complaint" value={visit.chief_complaint} />
            <Note label="Examination / vitals" value={visit.examination} />
            <Note label="Diagnosis" value={visit.diagnosis} />
            <Note label="Advice" value={visit.advice} />
          </div>
          {visit.follow_up_date ? (
            <p className="mt-5 inline-flex items-center gap-2 rounded-xl bg-brand-50 px-3.5 py-2 text-sm font-medium text-brand-800">
              Follow-up on {longDateFmt.format(new Date(`${visit.follow_up_date}T00:00:00`))}
            </p>
          ) : null}
        </section>

        <section className="card overflow-hidden">
          <div className="border-b border-slate-100 px-6 py-4">
            <h2 className="text-sm font-semibold">Prescription</h2>
          </div>
          {rx.length === 0 ? (
            <p className="px-6 py-8 text-sm text-slate-500">
              No medicines were prescribed for this visit.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="border-b border-slate-100 bg-slate-50/60">
                  <tr>
                    <th className="th">Medicine</th>
                    <th className="th">Dosage</th>
                    <th className="th">Frequency</th>
                    <th className="th">Duration</th>
                    <th className="th">Instructions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {rx.map((item) => (
                    <tr key={item.id}>
                      <td className="td font-medium text-slate-900">{item.drug_name}</td>
                      <td className="td">{item.dosage ?? "—"}</td>
                      <td className="td">{item.frequency ?? "—"}</td>
                      <td className="td whitespace-nowrap">
                        {item.duration_days ? `${item.duration_days} days` : "—"}
                      </td>
                      <td className="td">{item.instructions ?? "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <div className="hidden pt-10 text-right print:block">
          <p className="inline-block border-t border-slate-400 pt-1 text-xs text-slate-600">
            {doctorName}
          </p>
        </div>
      </div>
    </AppShell>
  );
}

function Note({ label, value }: { label: string; value: string | null }) {
  return (
    <div>
      <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
        {label}
      </p>
      <p className="mt-1 whitespace-pre-line text-sm leading-relaxed text-slate-700">
        {value || "—"}
      </p>
    </div>
  );
}
