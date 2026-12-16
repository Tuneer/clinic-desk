import type { Metadata } from "next";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { AppShell, PageHeader } from "@/components/app-shell";
import { IconBell, IconCheck } from "@/components/icons";
import { requireClinic } from "@/lib/clinic";

export const metadata: Metadata = { title: "Reminders — ClinicDesk" };

const STATUS_STYLES: Record<string, string> = {
  pending: "bg-amber-50 text-amber-800",
  sent: "bg-brand-50 text-brand-800",
  failed: "bg-red-50 text-red-700",
  cancelled: "bg-slate-100 text-slate-500",
};

const CHANNEL_LABELS: Record<string, string> = {
  whatsapp: "WhatsApp",
  sms: "SMS",
};

type ReminderRow = {
  id: string;
  channel: string;
  recipient_phone: string;
  template_key: string;
  payload: { patient_name?: string; message?: string } | null;
  scheduled_at: string;
  status: string;
  attempts: number;
  provider_message_id: string | null;
  sent_at: string | null;
  last_error: string | null;
  appointments: { scheduled_at: string; status: string } | null;
};

const dtFmt = new Intl.DateTimeFormat("en-IN", {
  day: "2-digit",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  hour12: true,
  timeZone: "Asia/Kolkata",
});

function mockId() {
  return `mock_${crypto.randomUUID().slice(0, 8)}`;
}

async function sendOne(formData: FormData) {
  "use server";
  const { supabase, membership } = await requireClinic();
  const id = String(formData.get("id") ?? "");
  if (!id) redirect("/reminders");

  const { data: row } = await supabase
    .from("reminders")
    .select("attempts")
    .eq("id", id)
    .eq("clinic_id", membership.clinic_id)
    .eq("status", "pending")
    .maybeSingle();
  if (!row) redirect("/reminders");

  const { error } = await supabase
    .from("reminders")
    .update({
      status: "sent",
      sent_at: new Date().toISOString(),
      attempts: (row.attempts ?? 0) + 1,
      provider_message_id: mockId(),
      last_error: null,
    })
    .eq("id", id)
    .eq("clinic_id", membership.clinic_id);
  if (error) redirect("/reminders?error=send");

  revalidatePath("/reminders");
  redirect("/reminders?sent=1");
}

async function sendDue() {
  "use server";
  const { supabase, membership } = await requireClinic();
  const now = new Date().toISOString();

  const { data } = await supabase
    .from("reminders")
    .select("id, attempts")
    .eq("clinic_id", membership.clinic_id)
    .eq("status", "pending")
    .lte("scheduled_at", now)
    .order("scheduled_at")
    .limit(100);

  for (const r of (data ?? []) as { id: string; attempts: number }[]) {
    await supabase
      .from("reminders")
      .update({
        status: "sent",
        sent_at: now,
        attempts: (r.attempts ?? 0) + 1,
        provider_message_id: mockId(),
        last_error: null,
      })
      .eq("id", r.id)
      .eq("clinic_id", membership.clinic_id)
      .eq("status", "pending");
  }

  revalidatePath("/reminders");
  redirect("/reminders?sent=1");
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
  searchParams: Promise<{ sent?: string; error?: string }>;
}) {
  const params = await searchParams;
  const { supabase, user, membership } = await requireClinic();
  const clinicId = membership.clinic_id;

  const { data: reminderData } = await supabase
    .from("reminders")
    .select(
      "id, channel, recipient_phone, template_key, payload, scheduled_at, status, attempts, provider_message_id, sent_at, last_error, appointments(scheduled_at, status)",
    )
    .eq("clinic_id", clinicId)
    .order("created_at", { ascending: false })
    .limit(100);

  const reminders = (reminderData as unknown as ReminderRow[] | null) ?? [];
  const pending = reminders.filter((r) => r.status === "pending").length;
  const sent = reminders.filter((r) => r.status === "sent").length;
  const now = Date.now();

  return (
    <AppShell
      clinicName={membership.clinics?.name ?? "Clinic"}
      userEmail={user.email ?? ""}
      role={membership.role}
      active="/reminders"
    >
      <PageHeader
        eyebrow="Outbox"
        title="Reminders"
        subtitle="Appointment reminders queued automatically whenever you book a visit."
        actions={
          <form action={sendDue}>
            <button type="submit" className="btn-primary" disabled={pending === 0}>
              <IconBell className="size-4" />
              Send due reminders
            </button>
          </form>
        }
      />

      <div className="mb-4 flex flex-wrap items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-sm text-amber-900">
        <span className="chip bg-amber-100 text-amber-800">Demo mode</span>
        <span>
          Messages are simulated — no real WhatsApp or SMS is sent yet. Connect a provider
          later and the same queue keeps working.
        </span>
      </div>

      {params.sent ? (
        <p className="mb-4 flex items-center gap-2 rounded-xl border border-brand-200 bg-brand-50 px-4 py-2.5 text-sm text-brand-800">
          <IconCheck className="size-4" />
          Reminder marked as sent (simulated).
        </p>
      ) : null}
      {params.error ? (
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
              Book an appointment and a reminder appears here automatically.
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
              const isDue = r.status === "pending" && new Date(r.scheduled_at).getTime() <= now;
              return (
                <li key={r.id} className="px-5 py-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-medium">{patientName}</p>
                        <span className="text-xs text-slate-400">{r.recipient_phone}</span>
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

                    {r.status === "pending" ? (
                      <div className="flex shrink-0 items-center gap-1.5">
                        <form action={sendOne}>
                          <input type="hidden" name="id" value={r.id} />
                          <button
                            type="submit"
                            className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
                              isDue
                                ? "border-brand-200 bg-brand-50 text-brand-800 hover:bg-brand-100"
                                : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                            }`}
                          >
                            Send now
                          </button>
                        </form>
                        <form action={cancelReminder}>
                          <input type="hidden" name="id" value={r.id} />
                          <button
                            type="submit"
                            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-500 transition hover:bg-slate-50 hover:text-slate-800"
                          >
                            Cancel
                          </button>
                        </form>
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
    </AppShell>
  );
}
