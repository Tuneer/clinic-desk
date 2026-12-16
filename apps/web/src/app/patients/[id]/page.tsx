import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AppShell, PageHeader } from "@/components/app-shell";
import {
  IconCalendar,
  IconChevronLeft,
  IconClipboard,
  IconPlus,
  IconReceipt,
} from "@/components/icons";
import { requireClinic } from "@/lib/clinic";

export const metadata: Metadata = { title: "Patient — ClinicDesk" };

const TABS = [
  { key: "appointments", label: "Appointments" },
  { key: "visits", label: "Visits" },
  { key: "invoices", label: "Invoices" },
  { key: "profile", label: "Profile" },
] as const;

type TabKey = (typeof TABS)[number]["key"];

const STATUS_STYLES: Record<string, string> = {
  booked: "bg-sky-50 text-sky-700",
  confirmed: "bg-brand-50 text-brand-800",
  checked_in: "bg-amber-50 text-amber-800",
  completed: "bg-slate-100 text-slate-600",
  cancelled: "bg-red-50 text-red-700",
  no_show: "bg-red-50 text-red-700",
  draft: "bg-slate-100 text-slate-600",
  unpaid: "bg-amber-50 text-amber-800",
  partial: "bg-sky-50 text-sky-700",
  paid: "bg-brand-50 text-brand-800",
  void: "bg-red-50 text-red-700",
};

type Patient = {
  id: string;
  full_name: string;
  phone: string;
  gender: "male" | "female" | "other" | null;
  dob: string | null;
  address: string | null;
  notes: string | null;
  created_at: string;
};

type AppointmentRow = {
  id: string;
  scheduled_at: string;
  duration_minutes: number;
  status: string;
  reason: string | null;
};

type InvoiceRow = {
  id: string;
  invoice_no: string;
  status: string;
  total: string;
  amount_paid: string;
  issued_at: string;
};

type VisitRow = {
  id: string;
  visited_at: string;
  chief_complaint: string | null;
  diagnosis: string | null;
  follow_up_date: string | null;
  doctor: { full_name: string } | null;
  prescription_items: { id: string }[];
};

const inr = (v: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(v);

const initialsOf = (name: string) =>
  name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join("");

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
  weekday: "short",
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "Asia/Kolkata",
});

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

export default async function PatientPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ tab?: string }>;
}) {
  const { id } = await params;
  const { tab } = await searchParams;
  const active: TabKey = TABS.some((t) => t.key === tab)
    ? (tab as TabKey)
    : "appointments";

  const { supabase, user, membership } = await requireClinic();

  const { data: patientData } = await supabase
    .from("patients")
    .select("id, full_name, phone, gender, dob, address, notes, created_at")
    .eq("id", id)
    .eq("clinic_id", membership.clinic_id)
    .maybeSingle();

  if (!patientData) notFound();
  const patient = patientData as Patient;

  const [{ data: apptData }, { data: invData }, { data: visitData }] = await Promise.all([
    supabase
      .from("appointments")
      .select("id, scheduled_at, duration_minutes, status, reason")
      .eq("clinic_id", membership.clinic_id)
      .eq("patient_id", id)
      .order("scheduled_at", { ascending: false })
      .limit(30),
    supabase
      .from("invoices")
      .select("id, invoice_no, status, total, amount_paid, issued_at")
      .eq("clinic_id", membership.clinic_id)
      .eq("patient_id", id)
      .order("issued_at", { ascending: false })
      .limit(30),
    supabase
      .from("visits")
      .select(
        "id, visited_at, chief_complaint, diagnosis, follow_up_date, doctor:profiles!visits_doctor_id_fkey(full_name), prescription_items(id)",
      )
      .eq("clinic_id", membership.clinic_id)
      .eq("patient_id", id)
      .order("visited_at", { ascending: false })
      .limit(30),
  ]);

  const appointments = (apptData as AppointmentRow[] | null) ?? [];
  const invoices = (invData as InvoiceRow[] | null) ?? [];
  const visits = (visitData as unknown as VisitRow[] | null) ?? [];

  const now = Date.now();
  const upcoming = appointments
    .filter(
      (a) =>
        new Date(a.scheduled_at).getTime() >= now &&
        !["cancelled", "no_show"].includes(a.status),
    )
    .sort(
      (a, b) =>
        new Date(a.scheduled_at).getTime() - new Date(b.scheduled_at).getTime(),
    );
  const past = appointments.filter((a) => !upcoming.includes(a));

  const lastVisit = appointments.find((a) => a.status === "completed");
  const billed = invoices
    .filter((i) => i.status !== "void")
    .reduce((s, i) => s + Number(i.total), 0);
  const due = invoices
    .filter((i) => ["unpaid", "partial"].includes(i.status))
    .reduce((s, i) => s + Number(i.total) - Number(i.amount_paid), 0);

  const age = ageOf(patient.dob);
  const subtitle = [
    patient.phone,
    patient.gender ? patient.gender[0].toUpperCase() + patient.gender.slice(1) : null,
    age !== null ? `${age} yrs` : null,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <AppShell
      clinicName={membership.clinics?.name ?? "Clinic"}
      userEmail={user.email ?? ""}
      role={membership.role}
      active="/patients"
    >
      <PageHeader
        eyebrow="Patient"
        title={patient.full_name}
        subtitle={subtitle}
        actions={
          <>
            <Link href="/patients" className="btn-secondary">
              <IconChevronLeft className="size-3.5" />
              All patients
            </Link>
            <Link href={`/appointments?patient=${patient.id}`} className="btn-secondary">
              <IconCalendar className="size-3.5" />
              Book
            </Link>
            <Link href={`/billing/new?patient=${patient.id}`} className="btn-primary">
              <IconPlus className="size-3.5" />
              Invoice
            </Link>
          </>
        }
      />

      <div className="mb-6 flex items-center gap-4">
        <span className="grid size-14 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-brand-600 to-brand-800 text-lg font-semibold text-white shadow-sm">
          {initialsOf(patient.full_name)}
        </span>
        <div className="grid flex-1 gap-3 sm:grid-cols-3">
          <MiniStat label="Visits booked" value={String(appointments.length)} />
          <MiniStat label="Billed" value={inr(billed)} />
          <MiniStat label="Outstanding" value={inr(due)} accent={due > 0} />
        </div>
      </div>

      <div className="mb-5 flex gap-1 overflow-x-auto border-b border-slate-200">
        {TABS.map((t) => (
          <Link
            key={t.key}
            href={`/patients/${patient.id}?tab=${t.key}`}
            className={`-mb-px whitespace-nowrap border-b-2 px-3.5 py-2.5 text-sm font-medium transition ${
              active === t.key
                ? "border-brand-700 text-brand-800"
                : "border-transparent text-slate-500 hover:border-slate-300 hover:text-slate-800"
            }`}
          >
            {t.label}
          </Link>
        ))}
      </div>

      {active === "appointments" ? (
        <div className="grid items-start gap-6 lg:grid-cols-2">
          <AppointmentGroup
            title="Upcoming"
            rows={upcoming}
            empty="No upcoming appointments."
          />
          <AppointmentGroup
            title="History"
            rows={past.slice(0, 15)}
            empty="No past appointments yet."
          />
        </div>
      ) : null}

      {active === "visits" ? (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <p className="text-sm text-slate-500">
              {visits.length === 0
                ? "No consultations recorded yet."
                : `${visits.length} ${visits.length === 1 ? "consultation" : "consultations"} on file`}
            </p>
            <Link
              href={`/patients/${patient.id}/visits/new`}
              className="btn-primary"
            >
              <IconPlus className="size-3.5" />
              Record visit
            </Link>
          </div>

          {visits.length === 0 ? (
            <div className="card px-6 py-14 text-center">
              <div className="mx-auto grid size-12 place-items-center rounded-2xl bg-slate-100 text-slate-400">
                <IconClipboard className="size-5" />
              </div>
              <p className="mt-4 text-sm font-medium text-slate-700">
                No visits recorded
              </p>
              <p className="mt-1 text-sm text-slate-500">
                Capture complaints, diagnosis and a prescription after a consultation.
              </p>
              <Link
                href={`/patients/${patient.id}/visits/new`}
                className="btn-primary mt-5"
              >
                <IconPlus className="size-3.5" />
                Record first visit
              </Link>
            </div>
          ) : (
            <ul className="grid gap-4 lg:grid-cols-2">
              {visits.map((v) => (
                <li key={v.id}>
                  <Link
                    href={`/visits/${v.id}`}
                    className="card group block p-5 transition hover:border-brand-600/40 hover:shadow-md"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="text-sm font-semibold tabular-nums">
                          {dateFmt.format(new Date(v.visited_at))} ·{" "}
                          {timeFmt.format(new Date(v.visited_at))}
                        </p>
                        <p className="mt-0.5 text-xs text-slate-500">
                          {v.doctor?.full_name || "Doctor"}
                        </p>
                      </div>
                      <span className="chip bg-slate-100 text-slate-600">
                        {v.prescription_items?.length ?? 0} meds
                      </span>
                    </div>
                    <p className="mt-3 line-clamp-2 text-sm font-medium text-slate-800 group-hover:text-brand-800">
                      {v.diagnosis || v.chief_complaint || "Consultation"}
                    </p>
                    {v.chief_complaint && v.diagnosis ? (
                      <p className="mt-1 line-clamp-2 text-xs text-slate-500">
                        Complaint: {v.chief_complaint}
                      </p>
                    ) : null}
                    {v.follow_up_date ? (
                      <p className="mt-2 text-xs font-medium text-brand-700">
                        Follow-up {dateFmt.format(new Date(`${v.follow_up_date}T00:00:00`))}
                      </p>
                    ) : null}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : null}

      {active === "invoices" ? (
        <div className="card overflow-hidden">
          {invoices.length === 0 ? (
            <div className="px-6 py-14 text-center">
              <div className="mx-auto grid size-12 place-items-center rounded-2xl bg-slate-100 text-slate-400">
                <IconReceipt className="size-5" />
              </div>
              <p className="mt-4 text-sm font-medium text-slate-700">
                No invoices yet
              </p>
              <Link
                href={`/billing/new?patient=${patient.id}`}
                className="btn-primary mt-5"
              >
                <IconPlus className="size-3.5" />
                Create invoice
              </Link>
            </div>
          ) : (
            <table className="w-full">
              <thead className="border-b border-slate-100 bg-slate-50/60">
                <tr>
                  <th className="th">Invoice</th>
                  <th className="th text-right">Total</th>
                  <th className="th text-right">Due</th>
                  <th className="th">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {invoices.map((inv) => {
                  const invDue = Number(inv.total) - Number(inv.amount_paid);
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
                          {dateFmt.format(new Date(inv.issued_at))}
                        </p>
                      </td>
                      <td className="td text-right tabular-nums">
                        {inr(Number(inv.total))}
                      </td>
                      <td className="td text-right tabular-nums">
                        {inr(Math.max(invDue, 0))}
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
      ) : null}

      {active === "profile" ? (
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="card p-6">
            <h2 className="text-sm font-semibold">Contact</h2>
            <dl className="mt-4 space-y-3.5 text-sm">
              <Detail label="Phone" value={patient.phone} />
              <Detail
                label="Gender"
                value={
                  patient.gender
                    ? patient.gender[0].toUpperCase() + patient.gender.slice(1)
                    : "—"
                }
              />
              <Detail
                label="Date of birth"
                value={
                  patient.dob
                    ? `${dateFmt.format(new Date(`${patient.dob}T00:00:00`))}${
                        age !== null ? ` (${age} yrs)` : ""
                      }`
                    : "—"
                }
              />
              <Detail label="Address" value={patient.address ?? "—"} />
              <Detail label="Registered" value={longDateFmt.format(new Date(patient.created_at))} />
              <Detail
                label="Last completed visit"
                value={
                  lastVisit
                    ? `${dateFmt.format(new Date(lastVisit.scheduled_at))} · ${timeFmt.format(
                        new Date(lastVisit.scheduled_at),
                      )}`
                    : "—"
                }
              />
            </dl>
          </div>

          <div className="card p-6">
            <h2 className="text-sm font-semibold">Clinical notes</h2>
            {patient.notes ? (
              <p className="mt-4 whitespace-pre-line text-sm leading-relaxed text-slate-700">
                {patient.notes}
              </p>
            ) : (
              <p className="mt-4 text-sm text-slate-500">
                No notes recorded for this patient.
              </p>
            )}
          </div>
        </div>
      ) : null}
    </AppShell>
  );
}

function MiniStat({
  label,
  value,
  accent,
}: {
  label: string;
  value: string;
  accent?: boolean;
}) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white px-4 py-3">
      <p className="text-[11px] font-medium uppercase tracking-wide text-slate-400">
        {label}
      </p>
      <p
        className={`mt-0.5 text-lg font-semibold tabular-nums ${
          accent ? "text-brand-800" : "text-ink-900"
        }`}
      >
        {value}
      </p>
    </div>
  );
}

function AppointmentGroup({
  title,
  rows,
  empty,
}: {
  title: string;
  rows: AppointmentRow[];
  empty: string;
}) {
  return (
    <section className="card overflow-hidden">
      <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3.5">
        <h2 className="text-sm font-semibold">{title}</h2>
        <span className="text-xs text-slate-400">{rows.length}</span>
      </div>
      {rows.length === 0 ? (
        <p className="px-5 py-8 text-sm text-slate-500">{empty}</p>
      ) : (
        <ul className="divide-y divide-slate-100">
          {rows.map((a) => (
            <li key={a.id} className="flex items-start justify-between gap-3 px-5 py-3">
              <div className="min-w-0">
                <p className="text-sm font-medium tabular-nums">
                  {dateFmt.format(new Date(a.scheduled_at))}
                </p>
                <p className="text-xs text-slate-500">
                  {timeFmt.format(new Date(a.scheduled_at))} · {a.duration_minutes} min
                  {a.reason ? ` · ${a.reason}` : ""}
                </p>
              </div>
              <span
                className={`chip capitalize ${
                  STATUS_STYLES[a.status] ?? "bg-slate-100 text-slate-600"
                }`}
              >
                {a.status.replace("_", " ")}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-6 border-b border-dashed border-slate-100 pb-3 last:border-0 last:pb-0">
      <dt className="shrink-0 text-slate-500">{label}</dt>
      <dd className="text-right font-medium text-slate-800">{value}</dd>
    </div>
  );
}
