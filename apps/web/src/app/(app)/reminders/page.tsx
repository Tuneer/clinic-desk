import type { Metadata } from "next";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { PageHeader } from "@/components/app-shell";
import { IconBell, IconCheck } from "@/components/icons";
import { requireClinic, type Clinic } from "@/lib/clinic";
import { emailConfigured, sendEmail } from "@/lib/email";
import { buildReminderEmail } from "@/lib/reminder-email";

export const metadata: Metadata = { title: "Reminders — ClinicDesk" };

const STATUS_STYLES: Record<string, string> = {
  pending: "bg-amber-50 text-amber-800",
  sent: "bg-brand-50 text-brand-800",
  failed: "bg-red-50 text-red-700",
  cancelled: "bg-slate-100 text-slate-500",
};

const CHANNEL_LABELS: Record<string, string> = {
  email: "Email",
  whatsapp: "WhatsApp",
  sms: "SMS",
};

type ReminderRow = {
  id: string;
  channel: string;
  recipient_phone: string | null;
  recipient_email: string | null;
  template_key: string;
  payload: { patient_name?: string; message?: string; appointment_at?: string } | null;
  scheduled_at: string;
  status: string;
  attempts: number;
  provider_message_id: string | null;
  sent_at: string | null;
  last_error: string | null;
  appointments: { scheduled_at: string; status: string } | null;
};

type ReminderToSend = {
  id: string;
  attempts: number;
  recipient_email: string | null;
  payload: { patient_name?: string; message?: string; appointment_at?: string } | null;
  appointments: { scheduled_at: string; status: string } | null;
};

type Client = Awaited<ReturnType<typeof requireClinic>>["supabase"];

const dtFmt = new Intl.DateTimeFormat("en-IN", {
  day: "2-digit",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  hour12: true,
  timeZone: "Asia/Kolkata",
});

async function deliverReminder(
  client: Client,
  clinic: Clinic | null,
  clinicId: string,
  row: ReminderToSend,
): Promise<boolean> {
  const attempts = (row.attempts ?? 0) + 1;
  const clinicName = clinic?.name ?? "ClinicDesk";

  if (!row.recipient_email) {
    await client
      .from("reminders")
      .update({
        status: "failed",
        attempts,
        last_error:
          "This reminder has no email address. Add an email to the patient and book the appointment again.",
      })
      .eq("id", row.id)
      .eq("clinic_id", clinicId);
    return false;
  }

  const mail = buildReminderEmail({
    clinic: {
      name: clinicName,
      phone: clinic?.phone ?? null,
      address: clinic?.address ?? null,
      email: clinic?.email ?? null,
    },
    patientName: row.payload?.patient_name ?? "there",
    when: row.appointments?.scheduled_at ?? row.payload?.appointment_at ?? null,
  });

  const result = await sendEmail({
    to: row.recipient_email,
    subject: mail.subject,
    text: mail.text,
    html: mail.html,
    replyTo: clinic?.email ?? null,
  });

  if (result.ok) {
    const { error } = await client
      .from("reminders")
      .update({
        status: "sent",
        sent_at: new Date().toISOString(),
        attempts,
        provider_message_id: result.id,
        last_error: null,
      })
      .eq("id", row.id)
      .eq("clinic_id", clinicId);
    return !error;
  }

  await client
    .from("reminders")
    .update({
      status: "failed",
      attempts,
      last_error: result.error.slice(0, 500),
    })
    .eq("id", row.id)
    .eq("clinic_id", clinicId);
  return false;
}

async function sendOne(formData: FormData) {
  "use server";
  const { supabase, membership } = await requireClinic();
  const id = String(formData.get("id") ?? "");
  if (!id) redirect("/reminders");

  const { data } = await supabase
    .from("reminders")
    .select(
      "id, attempts, recipient_email, payload, appointments!reminders_appointment_id_fkey(scheduled_at, status)",
    )
    .eq("id", id)
    .eq("clinic_id", membership.clinic_id)
    .in("status", ["pending", "failed"])
    .maybeSingle();
  const row = data as ReminderToSend | null;
  if (!row) redirect("/reminders");
  if (!emailConfigured()) redirect("/reminders?error=config");

  const ok = await deliverReminder(supabase, membership.clinics, membership.clinic_id, row);
  revalidatePath("/reminders");
  redirect(ok ? "/reminders?sent=1&failed=0" : "/reminders?sent=0&failed=1");
}

async function sendDue() {
  "use server";
  const { supabase, membership } = await requireClinic();
  const clinicId = membership.clinic_id;
  const nowIso = new Date().toISOString();

  const { data } = await supabase
    .from("reminders")
    .select(
      "id, attempts, recipient_email, payload, appointments!reminders_appointment_id_fkey(scheduled_at, status)",
    )
    .eq("clinic_id", clinicId)
    .eq("status", "pending")
    .lte("scheduled_at", nowIso)
    .order("scheduled_at")
    .limit(100);
  const rows = (data as ReminderToSend[] | null) ?? [];
  if (rows.length === 0) redirect("/reminders?none=1");
  if (!emailConfigured()) redirect("/reminders?error=config");

  let sent = 0;
  let failed = 0;
  for (const row of rows) {
    const ok = await deliverReminder(supabase, membership.clinics, clinicId, row);
    if (ok) sent += 1;
    else failed += 1;
  }

  revalidatePath("/reminders");
  redirect(`/reminders?sent=${sent}&failed=${failed}`);
}

async function cancelReminder(formData: FormData) {
  "use server";
  const { supabase, membership } = await requireClinic();
  const id = String(formData.get("id") ?? "");
  if (!id) redirect("/reminders");

  const { error } = await supabase
    .from("reminders")
    .update({ status: "cancelled" })
    .eq("id", id)
    .eq("clinic_id", membership.clinic_id)
    .eq("status", "pending");
  if (error) redirect("/reminders?error=send");

  revalidatePath("/reminders");
  redirect("/reminders");
}

export default async function RemindersPage({
  searchParams,
}: {
  searchParams: Promise<{
    sent?: string;
    failed?: string;
    none?: string;
    error?: string;
  }>;
}) {
  const params = await searchParams;
  const { supabase, membership } = await requireClinic();
  const clinicId = membership.clinic_id;
  const configOk = emailConfigured();

  const { data: reminderData } = await supabase
    .from("reminders")
    .select(
      "id, channel, recipient_phone, recipient_email, template_key, payload, scheduled_at, status, attempts, provider_message_id, sent_at, last_error, appointments!reminders_appointment_id_fkey(scheduled_at, status)",
    )
    .eq("clinic_id", clinicId)
    .order("created_at", { ascending: false })
    .limit(100);

  const reminders = (reminderData as unknown as ReminderRow[] | null) ?? [];
  const pending = reminders.filter((r) => r.status === "pending").length;
  const sent = reminders.filter((r) => r.status === "sent").length;
  const now = Date.now();

  const sentCount = params.sent !== undefined ? Number(params.sent) || 0 : null;
  const failedCount = params.failed !== undefined ? Number(params.failed) || 0 : 0;

  return (
    <>
      <PageHeader
        eyebrow="Outbox"
        title="Reminders"
        subtitle="Appointment reminders are emailed to patients automatically whenever you book a visit."
        actions={
          <form action={sendDue}>
            <button
              type="submit"
              className="btn-primary"
              disabled={pending === 0 || !configOk}
            >
              <IconBell className="size-4" />
              Send due reminders
            </button>
          </form>
        }
      />

      {!configOk ? (
        <div className="mb-4 flex flex-wrap items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-sm text-amber-900">
          <span className="chip bg-amber-100 text-amber-800">Email not configured</span>
          <span>
            Reminders are queued but cannot be sent until the clinic&apos;s email
            service is set up (SMTP host, user, app password and sender address).
          </span>
        </div>
      ) : null}

      {sentCount !== null && failedCount === 0 ? (
        <p className="mb-4 flex items-center gap-2 rounded-xl border border-brand-200 bg-brand-50 px-4 py-2.5 text-sm text-brand-800">
          <IconCheck className="size-4" />
          {sentCount === 1 ? "Reminder sent by email." : `${sentCount} reminders sent by email.`}
        </p>
      ) : null}
      {sentCount !== null && failedCount > 0 ? (
        <p className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-700">
          {sentCount > 0 ? `${sentCount} sent, ` : ""}
          {failedCount} could not be sent. The error is shown under the reminder — fix it
          and press Retry.
        </p>
      ) : null}
      {params.none ? (
        <p className="mb-4 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm text-slate-600">
          No reminders are due yet. Pending reminders send at their scheduled time.
        </p>
      ) : null}
      {params.error === "config" ? (
        <p className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-700">
          Email is not configured yet, so nothing was sent. Add the SMTP settings and try again.
        </p>
      ) : null}
      {params.error === "send" ? (
        <p className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-700">
          Could not update the reminder. Try again.
        </p>
      ) : null}

      <div className="card overflow-hidden">
        {reminders.length === 0 ? (
          <div className="px-6 py-16 text-center">
            <div className="mx-auto grid size-12 place-items-center rounded-2xl bg-slate-100 text-slate-400">
              <IconBell className="size-5" />
            </div>
            <p className="mt-4 text-sm font-medium text-slate-700">No reminders yet</p>
            <p className="mt-1 text-sm text-slate-500">
              Book an appointment for a patient with an email and a reminder appears here automatically.
            </p>
            <a href="/appointments" className="btn-primary mt-5">
              Book appointment
            </a>
          </div>
        ) : (
          <ul className="divide-y divide-slate-100">
            {reminders.map((r) => {
              const patientName = r.payload?.patient_name ?? "Patient";
              const apptAt = r.appointments?.scheduled_at;
              const recipient = r.recipient_email ?? r.recipient_phone ?? "No recipient email";
              const isDue = r.status === "pending" && new Date(r.scheduled_at).getTime() <= now;
              return (
                <li key={r.id} className="px-5 py-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-medium">{patientName}</p>
                        <span className="text-xs text-slate-400">{recipient}</span>
                        <span
                          className={`chip capitalize ${
                            STATUS_STYLES[r.status] ?? "bg-slate-100 text-slate-600"
                          }`}
                        >
                          {r.status}
                        </span>
                        <span className="chip bg-slate-100 text-slate-600">
                          {CHANNEL_LABELS[r.channel] ?? r.channel}
                        </span>
                      </div>
                      <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-slate-600">
                        {r.payload?.message ?? "Appointment reminder"}
                      </p>
                      <p className="mt-1.5 text-xs text-slate-400">
                        {apptAt
                          ? `Appointment ${dtFmt.format(new Date(apptAt))}`
                          : "Appointment removed"}
                        {r.status === "pending"
                          ? ` · scheduled to send ${dtFmt.format(new Date(r.scheduled_at))}`
                          : ""}
                        {r.sent_at ? ` · sent ${dtFmt.format(new Date(r.sent_at))}` : ""}
                        {r.provider_message_id ? ` · ${r.provider_message_id}` : ""}
                        {r.attempts > 0 ? ` · attempt ${r.attempts}` : ""}
                      </p>
                      {r.last_error ? (
                        <p className="mt-1 text-xs text-red-600">{r.last_error}</p>
                      ) : null}
                    </div>

                    {r.status === "pending" || r.status === "failed" ? (
                      <div className="flex shrink-0 items-center gap-1.5">
                        <form action={sendOne}>
                          <input type="hidden" name="id" value={r.id} />
                          <button
                            type="submit"
                            disabled={!configOk}
                            className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium transition disabled:cursor-not-allowed disabled:opacity-50 ${
                              isDue || r.status === "failed"
                                ? "border-brand-200 bg-brand-50 text-brand-800 hover:bg-brand-100"
                                : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                            }`}
                          >
                            {r.status === "failed" ? "Retry" : "Send now"}
                          </button>
                        </form>
                        {r.status === "pending" ? (
                          <form action={cancelReminder}>
                            <input type="hidden" name="id" value={r.id} />
                            <button
                              type="submit"
                              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-500 transition hover:bg-slate-50 hover:text-slate-800"
                            >
                              Cancel
                            </button>
                          </form>
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <p className="mt-3 text-xs text-slate-400">
        {reminders.length} shown · {pending} pending · {sent} sent
      </p>
    </>
  );
}
