import Link from "next/link";
import { revalidatePath } from "next/cache";
import { PageHeader } from "@/components/app-shell";
import {
  IconCalendar,
  IconChevronRight,
  IconPlus,
  IconReceipt,
  IconUsers,
} from "@/components/icons";
import { getSession } from "@/lib/clinic";
import { getPlanInfo } from "@/lib/plan";
import { createClient } from "@/lib/supabase/server";

const DAY_MS = 24 * 60 * 60 * 1000;
const IST_OFFSET = "+05:30";
const inr = (v: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(v);

const STATUS_DOT: Record<string, string> = {
  booked: "bg-sky-400",
  confirmed: "bg-brand-500",
  checked_in: "bg-amber-400",
  completed: "bg-slate-300",
  cancelled: "bg-red-400",
  no_show: "bg-red-400",
};

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ admin?: string }>;
}) {
  const params = await searchParams;
  const { supabase, user, membership } = await getSession();

  async function createClinic(formData: FormData) {
    "use server";
    const name = String(formData.get("name") ?? "").trim();
    if (name.length < 2) return;

    const supabase = await createClient();
    const { error } = await supabase.rpc("create_clinic", { p_name: name });
    if (error) throw new Error(error.message);

    revalidatePath("/dashboard");
  }

  if (!membership) {
    return (
      <main className="grid min-h-dvh place-items-center px-4">
        <div className="w-full max-w-md">
          <div className="mb-6 text-center">
            <div className="mx-auto mb-4 grid size-12 place-items-center rounded-2xl bg-gradient-to-br from-brand-600 to-emerald-500 text-lg font-bold text-white shadow-lg shadow-brand-600/20">
              C
            </div>
            <h1 className="text-2xl font-semibold tracking-tight">
              Set up your clinic
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              Signed in as {user.email}
            </p>
          </div>
          <div className="card p-6">
            <form action={createClinic} className="space-y-4">
              <label className="block">
                <span className="label">Clinic name</span>
                <input
                  name="name"
                  required
                  minLength={2}
                  placeholder="Asha Family Clinic"
                  className="input"
                />
              </label>
              <button type="submit" className="btn-primary w-full">
                Create clinic
              </button>
            </form>
          </div>
        </div>
      </main>
    );
  }

  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
  }).format(new Date());
  const dayStart = new Date(`${today}T00:00:00${IST_OFFSET}`);
  const dayEnd = new Date(dayStart.getTime() + DAY_MS);

  const [{ count: patientCount }, { data: appts }, { data: pays }, { data: open }] =
    await Promise.all([
      supabase
        .from("patients")
        .select("id", { count: "exact", head: true })
        .eq("clinic_id", membership.clinic_id)
        .is("archived_at", null),
      supabase
        .from("appointments")
        .select("id, scheduled_at, status, reason, patients!appointments_patient_id_fkey(full_name)")
        .eq("clinic_id", membership.clinic_id)
        .gte("scheduled_at", dayStart.toISOString())
        .lt("scheduled_at", dayEnd.toISOString())
        .order("scheduled_at"),
      supabase
        .from("payments")
        .select("amount")
        .eq("clinic_id", membership.clinic_id)
        .gte("paid_at", dayStart.toISOString()),
      supabase
        .from("invoices")
        .select("total, amount_paid")
        .eq("clinic_id", membership.clinic_id)
        .in("status", ["unpaid", "partial"]),
    ]);

  const appointments =
    (appts as unknown as {
      id: string;
      scheduled_at: string;
      status: string;
      reason: string | null;
      patients: { full_name: string } | null;
    }[] | null) ?? [];
  const collected = ((pays ?? []) as { amount: string }[]).reduce(
    (s, p) => s + Number(p.amount),
    0,
  );
  const outstanding = ((open ?? []) as { total: string; amount_paid: string }[]).reduce(
    (s, i) => s + Number(i.total) - Number(i.amount_paid),
    0,
  );
  const upcoming = appointments.filter((a) =>
    ["booked", "confirmed", "checked_in"].includes(a.status),
  );
  const timeFmt = new Intl.DateTimeFormat("en-IN", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
    timeZone: "Asia/Kolkata",
  });
  const planInfo = getPlanInfo(membership.clinics);
  const trialDays = planInfo.daysLeft ?? 0;

  return (
    <>
      <PageHeader
        eyebrow={new Intl.DateTimeFormat("en-IN", {
          weekday: "long",
          day: "numeric",
          month: "long",
          timeZone: "Asia/Kolkata",
        }).format(new Date())}
        title={`Good day${membership.role === "doctor" ? ", Doctor" : ""}`}
        subtitle="Here's how today is going at the clinic."
        actions={
          <>
            <Link href="/patients/new" className="btn-secondary">
              <IconPlus className="size-3.5" />
              New patient
            </Link>
            <Link href="/appointments" className="btn-primary">
              <IconCalendar className="size-3.5" />
              Book appointment
            </Link>
          </>
        }
      />

      {params.admin === "denied" ? (
        <p className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-700">
          That area is limited to platform administrators.
        </p>
      ) : null}

      {planInfo.effectiveStatus === "trialing" ? (
        <div
          className={`mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border px-4 py-3 ${
            trialDays <= 3
              ? "border-amber-200 bg-amber-50"
              : "border-brand-200 bg-brand-50/70"
          }`}
        >
          <p className={`text-sm ${trialDays <= 3 ? "text-amber-900" : "text-brand-900"}`}>
            <span className="font-semibold">
              Free trial · {trialDays} {trialDays === 1 ? "day" : "days"} left.
            </span>{" "}
            <span className={trialDays <= 3 ? "text-amber-800" : "text-brand-800"}>
              Every feature is unlocked during the trial. Choose a plan to keep your clinic
              running after it ends.
            </span>
          </p>
          <Link href="/plan" className="btn-primary py-1.5 text-xs">
            View plans
          </Link>
        </div>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Patients"
          value={String(patientCount ?? 0)}
          note="Registered"
          icon={<IconUsers className="size-4" />}
        />
        <StatCard
          label="Today"
          value={String(appointments.length)}
          note={`${upcoming.length} still pending`}
          icon={<IconCalendar className="size-4" />}
        />
        <StatCard
          label="Collected today"
          value={inr(collected)}
          note="Cash + UPI + card"
          icon={<IconReceipt className="size-4" />}
          accent
        />
        <StatCard
          label="Outstanding"
          value={inr(outstanding)}
          note="Across unpaid invoices"
          icon={<IconReceipt className="size-4" />}
        />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-5">
        <section className="card lg:col-span-3">
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
            <div>
              <h2 className="text-sm font-semibold">Today&apos;s schedule</h2>
              <p className="text-xs text-slate-500">
                {appointments.length} appointments
              </p>
            </div>
            <Link
              href="/appointments"
              className="btn-ghost text-brand-700 hover:bg-brand-50"
            >
              Open day view <IconChevronRight className="size-3.5" />
            </Link>
          </div>
          {appointments.length === 0 ? (
            <div className="px-5 py-10 text-center">
              <p className="text-sm text-slate-500">
                No appointments yet for today.
              </p>
              <Link href="/appointments" className="btn-primary mt-4">
                Book the first one
              </Link>
            </div>
          ) : (
            <ul className="divide-y divide-slate-100">
              {appointments.slice(0, 6).map((a) => (
                <li key={a.id} className="flex items-center gap-4 px-5 py-3">
                  <div className="w-16 shrink-0 text-sm font-semibold tabular-nums">
                    {timeFmt.format(new Date(a.scheduled_at))}
                  </div>
                  <span
                    className={`size-2 shrink-0 rounded-full ${
                      STATUS_DOT[a.status] ?? "bg-slate-300"
                    }`}
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">
                      {a.patients?.full_name ?? "Patient"}
                    </p>
                    {a.reason ? (
                      <p className="truncate text-xs text-slate-500">{a.reason}</p>
                    ) : null}
                  </div>
                  <span className="chip bg-slate-100 text-slate-600 capitalize">
                    {a.status.replace("_", " ")}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="card p-5 lg:col-span-2">
          <h2 className="text-sm font-semibold">Quick actions</h2>
          <p className="text-xs text-slate-500">Everything the front desk needs.</p>
          <div className="mt-4 grid gap-2">
            <QuickAction
              href="/patients/new"
              title="Add a patient"
              note="Name, phone, email, notes"
            />
            <QuickAction
              href="/billing/new"
              title="Create an invoice"
              note="Consultation, meds, procedures"
            />
            <QuickAction
              href="/billing"
              title="Collect a payment"
              note="Settle dues, print receipts"
            />
            <QuickAction
              href="/appointments"
              title="Check in a patient"
              note="Update today's queue"
            />
            <QuickAction
              href="/reminders"
              title="Send reminders"
              note="Email outbox for appointments"
            />
            <QuickAction
              href="/reports"
              title="View reports"
              note="Collections and pending dues"
            />
          </div>
        </section>
      </div>
    </>
  );
}

function StatCard({
  label,
  value,
  note,
  icon,
  accent,
}: {
  label: string;
  value: string;
  note: string;
  icon: React.ReactNode;
  accent?: boolean;
}) {
  return (
    <div className={`card p-5 ${accent ? "ring-1 ring-brand-600/10" : ""}`}>
      <div className="flex items-center justify-between">
        <p className="text-[13px] font-medium text-slate-500">{label}</p>
        <span
          className={`grid size-8 place-items-center rounded-lg ${
            accent ? "bg-brand-50 text-brand-700" : "bg-slate-100 text-slate-500"
          }`}
        >
          {icon}
        </span>
      </div>
      <p className="mt-2 text-[26px] font-semibold leading-none tracking-tight tabular-nums">
        {value}
      </p>
      <p className="mt-1.5 text-xs text-slate-400">{note}</p>
    </div>
  );
}

function QuickAction({
  href,
  title,
  note,
}: {
  href: string;
  title: string;
  note: string;
}) {
  return (
    <Link
      href={href}
      className="group flex items-center justify-between rounded-xl border border-slate-200/80 px-3.5 py-3 transition hover:border-brand-600/40 hover:bg-brand-50/40"
    >
      <div>
        <p className="text-sm font-medium">{title}</p>
        <p className="text-xs text-slate-500">{note}</p>
      </div>
      <IconChevronRight className="size-4 text-slate-300 transition group-hover:text-brand-700" />
    </Link>
  );
}
