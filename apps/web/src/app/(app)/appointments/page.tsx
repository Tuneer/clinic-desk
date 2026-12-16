import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { PageHeader } from "@/components/app-shell";
import { IconChevronLeft, IconChevronRight, IconPlus } from "@/components/icons";
import { requireClinic } from "@/lib/clinic";

export const metadata: Metadata = { title: "Appointments — ClinicDesk" };

const DAY_MS = 24 * 60 * 60 * 1000;
const IST_OFFSET = "+05:30";

function istToday() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(
    new Date(),
  );
}

function dayRange(day: string) {
  const start = new Date(`${day}T00:00:00${IST_OFFSET}`);
  return { start, end: new Date(start.getTime() + DAY_MS) };
}

const STATUS_STYLES: Record<string, string> = {
  booked: "bg-sky-50 text-sky-700",
  confirmed: "bg-brand-50 text-brand-800",
  checked_in: "bg-amber-50 text-amber-800",
  completed: "bg-slate-100 text-slate-600",
  cancelled: "bg-red-50 text-red-700",
  no_show: "bg-red-50 text-red-700",
};

type AppointmentRow = {
  id: string;
  patient_id: string;
  scheduled_at: string;
  duration_minutes: number;
  status: string;
  reason: string | null;
  patients: { full_name: string; phone: string } | null;
  doctor: { full_name: string } | null;
};

async function bookAppointment(formData: FormData) {
  "use server";
  const { supabase, user, membership } = await requireClinic();

  const patientId = String(formData.get("patient_id") ?? "");
  const day = String(formData.get("day") ?? "");
  const time = String(formData.get("time") ?? "");
  const duration = Number(formData.get("duration") ?? 15) || 15;
  const reason = String(formData.get("reason") ?? "").trim() || null;

  if (!patientId || !/^\d{4}-\d{2}-\d{2}$/.test(day) || !/^\d{2}:\d{2}$/.test(time)) {
    redirect(`/appointments?d=${encodeURIComponent(day)}&error=missing`);
  }

  const scheduled = new Date(`${day}T${time}:00${IST_OFFSET}`);
  const doctorId = membership.role === "receptionist" ? null : user.id;

  const { start, end } = dayRange(day);
  let sameDayQuery = supabase
    .from("appointments")
    .select("scheduled_at, duration_minutes")
    .eq("clinic_id", membership.clinic_id)
    .gte("scheduled_at", start.toISOString())
    .lt("scheduled_at", end.toISOString())
    .in("status", ["booked", "confirmed", "checked_in"]);
  sameDayQuery = doctorId
    ? sameDayQuery.eq("doctor_id", doctorId)
    : sameDayQuery.is("doctor_id", null);
  const { data: sameDay } = await sameDayQuery;

  const clash = (sameDay ?? []).some((a) => {
    const aStart = new Date(a.scheduled_at as string).getTime();
    const aEnd = aStart + (a.duration_minutes as number) * 60_000;
    const bStart = scheduled.getTime();
    const bEnd = bStart + duration * 60_000;
    return aStart < bEnd && bStart < aEnd;
  });
  if (clash) redirect(`/appointments?d=${day}&error=slot`);

  const [{ data: inserted, error }, { data: patient }] = await Promise.all([
    supabase
      .from("appointments")
      .insert({
        clinic_id: membership.clinic_id,
        patient_id: patientId,
        doctor_id: doctorId,
        scheduled_at: scheduled.toISOString(),
        duration_minutes: duration,
        reason,
        created_by: user.id,
      })
      .select("id")
      .single(),
    supabase
      .from("patients")
      .select("full_name, phone, email")
      .eq("id", patientId)
      .eq("clinic_id", membership.clinic_id)
      .maybeSingle(),
  ]);
  if (error || !inserted) redirect(`/appointments?d=${day}&error=save`);

  if (patient?.email) {
    const clinic = membership.clinics;
    const hours = clinic?.reminder_hours_before ?? 24;
    const dueAt = new Date(
      Math.max(scheduled.getTime() - hours * 3_600_000, Date.now()),
    );
    const dayLabel = new Intl.DateTimeFormat("en-IN", {
      weekday: "short",
      day: "numeric",
      month: "short",
      timeZone: "Asia/Kolkata",
    }).format(scheduled);
    const timeLabel = new Intl.DateTimeFormat("en-IN", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
      timeZone: "Asia/Kolkata",
    }).format(scheduled);
    const { error: reminderError } = await supabase.from("reminders").insert({
      clinic_id: membership.clinic_id,
      appointment_id: inserted.id,
      channel: "email",
      recipient_email: patient.email,
      recipient_phone: patient.phone,
      template_key: "appointment_reminder",
      payload: {
        patient_name: patient.full_name,
        appointment_at: scheduled.toISOString(),
        message: `Hi ${patient.full_name}, this is a reminder for your appointment at ${
          clinic?.name ?? "the clinic"
        } on ${dayLabel} at ${timeLabel}. Reply to reschedule.`,
      },
      scheduled_at: dueAt.toISOString(),
      status: "pending",
    });
    if (reminderError) console.error("reminder insert failed:", reminderError.message);
  }

  revalidatePath("/appointments");
  revalidatePath("/reminders");
  redirect(`/appointments?d=${day}`);
}

async function setStatus(formData: FormData) {
  "use server";
  const { supabase, membership } = await requireClinic();
  const id = String(formData.get("id") ?? "");
  const status = String(formData.get("status") ?? "");
  const day = String(formData.get("day") ?? "");
  if (!["confirmed", "checked_in", "completed", "cancelled", "no_show"].includes(status)) {
    return;
  }
  const { error } = await supabase
    .from("appointments")
    .update({ status })
    .eq("id", id)
    .eq("clinic_id", membership.clinic_id);
  if (error) throw new Error(error.message);

  if (status === "cancelled") {
    await supabase
      .from("reminders")
      .update({ status: "cancelled" })
      .eq("appointment_id", id)
      .eq("clinic_id", membership.clinic_id)
      .eq("status", "pending");
  }

  revalidatePath("/appointments");
  revalidatePath("/reminders");
  redirect(`/appointments?d=${day}`);
}

export default async function AppointmentsPage({
  searchParams,
}: {
  searchParams: Promise<{ d?: string; error?: string; patient?: string }>;
}) {
  const params = await searchParams;
  const day = /^\d{4}-\d{2}-\d{2}$/.test(params.d ?? "") ? params.d! : istToday();
  const { supabase, user, membership } = await requireClinic();
  const clinicName = membership.clinics?.name ?? "Clinic";

  const { start, end } = dayRange(day);
  const [{ data: apptData }, { data: patientData }] = await Promise.all([
    supabase
      .from("appointments")
      .select(
        "id, patient_id, scheduled_at, duration_minutes, status, reason, patients!appointments_patient_id_fkey(full_name, phone), doctor:profiles!appointments_doctor_id_fkey(full_name)",
      )
      .eq("clinic_id", membership.clinic_id)
      .gte("scheduled_at", start.toISOString())
      .lt("scheduled_at", end.toISOString())
      .order("scheduled_at"),
    supabase
      .from("patients")
      .select("id, full_name, phone, email")
      .eq("clinic_id", membership.clinic_id)
      .is("archived_at", null)
      .order("full_name")
      .limit(300),
  ]);

  const appointments = (apptData as unknown as AppointmentRow[] | null) ?? [];
  const patients =
    (patientData as { id: string; full_name: string; phone: string; email: string | null }[] | null) ??
    [];

  const prefillId = params.patient ?? "";
  let prefillPatient = patients.find((p) => p.id === prefillId) ?? null;
  if (prefillId && !prefillPatient) {
    const { data } = await supabase
      .from("patients")
      .select("id, full_name, phone, email")
      .eq("clinic_id", membership.clinic_id)
      .eq("id", prefillId)
      .maybeSingle();
    prefillPatient =
      (data as { id: string; full_name: string; phone: string; email: string | null } | null) ?? null;
  }
  const patientOptions = prefillPatient
    ? [prefillPatient, ...patients.filter((p) => p.id !== prefillPatient.id)]
    : patients;

  const timeFmt = new Intl.DateTimeFormat("en-IN", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
    timeZone: "Asia/Kolkata",
  });
  const dayFmt = new Intl.DateTimeFormat("en-IN", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "Asia/Kolkata",
  });

  const istDay = (offsetMs: number) =>
    new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(
      new Date(start.getTime() + offsetMs),
    );
  const prev = istDay(-DAY_MS);
  const next = istDay(DAY_MS);
  const isToday = day === istToday();

  const pending = appointments.filter((a) =>
    ["booked", "confirmed", "checked_in"].includes(a.status),
  ).length;

  return (
    <>
      <PageHeader
        eyebrow="Front desk"
        title="Appointments"
        subtitle={`${dayFmt.format(start)} · ${appointments.length} booked · ${pending} pending`}
        actions={
          <>
            <form action="/appointments" className="flex items-center gap-1">
              <input type="hidden" name="d" value={prev} />
              <button
                type="submit"
                title="Previous day"
                className="grid size-9 place-items-center rounded-l-xl border border-slate-300 bg-white text-slate-500 transition hover:bg-slate-50"
              >
                <IconChevronLeft />
              </button>
            </form>
            <form action="/appointments">
              <input
                type="date"
                name="d"
                defaultValue={day}
                className="input w-[150px] py-2"
              />
            </form>
            <form action="/appointments" className="flex items-center">
              <input type="hidden" name="d" value={next} />
              <button
                type="submit"
                title="Next day"
                className="grid size-9 place-items-center rounded-xl border border-slate-300 bg-white text-slate-500 transition hover:bg-slate-50"
              >
                <IconChevronRight />
              </button>
            </form>
            {!isToday ? (
              <a href="/appointments" className="btn-secondary">
                Today
              </a>
            ) : null}
          </>
        }
      />

      {params.error ? (
        <p className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-700">
          {params.error === "slot"
            ? "That slot overlaps an existing appointment."
            : params.error === "missing"
              ? "Pick a patient, date and time."
              : "Could not save the appointment. Try again."}
        </p>
      ) : null}

      <div className="grid items-start gap-6 lg:grid-cols-5">
        <section className="card overflow-hidden lg:col-span-3">
          {appointments.length === 0 ? (
            <div className="px-6 py-16 text-center">
              <p className="text-sm font-medium text-slate-700">
                Nothing booked for this day
              </p>
              <p className="mt-1 text-sm text-slate-500">
                Use the booking panel to add the first appointment.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-slate-100">
              {appointments.map((a) => (
                <li key={a.id} className="flex items-start gap-4 px-5 py-4">
                  <div className="w-[74px] shrink-0">
                    <p className="text-sm font-semibold tabular-nums">
                      {timeFmt.format(new Date(a.scheduled_at))}
                    </p>
                    <p className="text-[11px] text-slate-400">
                      {a.duration_minutes} min
                    </p>
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">
                      {a.patients?.full_name ?? "Unknown patient"}
                    </p>
                    <p className="truncate text-xs text-slate-500">
                      {a.patients?.phone}
                      {a.reason ? ` · ${a.reason}` : ""}
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-1.5">
                    <span
                      className={`chip capitalize ${
                        STATUS_STYLES[a.status] ?? "bg-slate-100 text-slate-600"
                      }`}
                    >
                      {a.status.replace("_", " ")}
                    </span>
                    <div className="flex gap-1">
                      {a.status === "booked" ? (
                        <StatusButton id={a.id} day={day} status="confirmed" label="Confirm" />
                      ) : null}
                      {["booked", "confirmed"].includes(a.status) ? (
                        <StatusButton id={a.id} day={day} status="checked_in" label="Check in" />
                      ) : null}
                      {a.status === "checked_in" ? (
                        <StatusButton id={a.id} day={day} status="completed" label="Done" />
                      ) : null}
                      {["checked_in", "completed"].includes(a.status) ? (
                        <a
                          href={`/patients/${a.patient_id}/visits/new?appointment=${a.id}`}
                          className="rounded-lg border border-brand-200 bg-brand-50 px-2 py-1 text-[11px] font-medium text-brand-800 transition hover:bg-brand-100"
                        >
                          Visit
                        </a>
                      ) : null}
                      {["booked", "confirmed", "checked_in"].includes(a.status) ? (
                        <StatusButton id={a.id} day={day} status="cancelled" label="Cancel" />
                      ) : null}
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="card p-5 lg:sticky lg:top-6 lg:col-span-2">
          <div className="mb-4 flex items-center gap-2">
            <span className="grid size-8 place-items-center rounded-lg bg-brand-50 text-brand-700">
              <IconPlus className="size-4" />
            </span>
            <div>
              <h2 className="text-sm font-semibold">Book appointment</h2>
              <p className="text-xs text-slate-500">For {dayFmt.format(start)}</p>
            </div>
          </div>

          {patients.length === 0 ? (
            <p className="text-sm text-slate-500">
              Add a patient first, then book here.{" "}
              <a href="/patients/new" className="font-medium text-brand-700 hover:underline">
                Add patient
              </a>
            </p>
          ) : (
            <form action={bookAppointment} className="space-y-3.5">
              <input type="hidden" name="day" value={day} />
              <label className="block">
                <span className="label">
                  Patient <span className="text-red-500">*</span>
                </span>
                <select
                  name="patient_id"
                  required
                  className="input"
                  defaultValue={prefillPatient?.id ?? ""}
                >
                  <option value="" disabled>
                    Select patient
                  </option>
                  {patientOptions.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.full_name} · {p.phone}
                    </option>
                  ))}
                </select>
                <span className="mt-1.5 block text-xs text-slate-400">
                  The reminder is emailed to the patient&apos;s email address. Patients without an
                  email on file won&apos;t get a reminder.
                </span>
              </label>
              <div className="grid grid-cols-2 gap-3">
                <label className="block">
                  <span className="label">
                    Time <span className="text-red-500">*</span>
                  </span>
                  <input type="time" name="time" required className="input" />
                </label>
                <label className="block">
                  <span className="label">Duration</span>
                  <select name="duration" defaultValue="15" className="input">
                    {[10, 15, 20, 30, 45, 60].map((m) => (
                      <option key={m} value={m}>
                        {m} min
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <label className="block">
                <span className="label">Reason</span>
                <input
                  name="reason"
                  placeholder="Follow-up, fever…"
                  className="input"
                />
              </label>
              <button type="submit" className="btn-primary w-full">
                Book appointment
              </button>
            </form>
          )}
        </section>
      </div>
    </>
  );
}

function StatusButton({
  id,
  day,
  status,
  label,
}: {
  id: string;
  day: string;
  status: string;
  label: string;
}) {
  return (
    <form action={setStatus}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="day" value={day} />
      <input type="hidden" name="status" value={status} />
      <button
        type="submit"
        className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-600 transition hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900"
      >
        {label}
      </button>
    </form>
  );
}
