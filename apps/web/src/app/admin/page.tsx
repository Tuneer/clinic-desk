import Link from "next/link";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { Metadata } from "next";
import {
  IconBell,
  IconCheck,
  IconLogout,
  IconStethoscope,
  IconUsers,
} from "@/components/icons";
import { getSession } from "@/lib/clinic";
import { PLAN_LABELS } from "@/lib/plan";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Admin — ClinicDesk" };

type AdminClinic = {
  id: string;
  name: string;
  created_at: string;
  plan: string;
  plan_status: string;
  trial_ends_at: string | null;
  paid_until: string | null;
  activated_at: string | null;
  owner_email: string | null;
  owner_name: string | null;
  staff_count: number;
  has_access: boolean;
};

type AdminPayment = {
  id: string;
  clinic_id: string;
  clinic_name: string;
  plan: string;
  amount: number;
  reference: string;
  note: string | null;
  status: string;
  months: number | null;
  period_start: string | null;
  period_end: string | null;
  created_at: string;
  submitted_email: string | null;
};

async function requirePlatformAdmin() {
  const { supabase, user } = await getSession();
  const { data, error } = await supabase.rpc("is_platform_admin");
  if (error || data !== true) redirect("/dashboard?admin=denied");
  return { supabase, user };
}

async function approvePayment(formData: FormData) {
  "use server";
  const { supabase } = await requirePlatformAdmin();

  const paymentId = String(formData.get("payment_id") ?? "");
  const clinicId = String(formData.get("clinic_id") ?? "");
  const plan = String(formData.get("plan") ?? "");
  const months = Number(formData.get("months") ?? 0);
  const amount = Number(formData.get("amount") ?? 0);
  const reference = String(formData.get("reference") ?? "").trim() || null;

  if (!paymentId || !clinicId) redirect("/admin?error=Missing payment or clinic.");
  if (!["solo", "clinic", "multi"].includes(plan)) redirect("/admin?error=Pick a valid plan.");
  if (!Number.isInteger(months) || months < 1 || months > 120) {
    redirect("/admin?error=Months must be between 1 and 120.");
  }
  if (!(amount >= 0)) redirect("/admin?error=Amount must be zero or more.");

  const { error } = await supabase.rpc("admin_activate_clinic", {
    p_clinic: clinicId,
    p_plan: plan,
    p_months: months,
    p_amount: amount,
    p_reference: reference,
    p_payment: paymentId,
  });
  if (error) redirect(`/admin?error=${encodeURIComponent(error.message)}`);

  revalidatePath("/admin");
  redirect("/admin?done=approved");
}

async function rejectPayment(formData: FormData) {
  "use server";
  const { supabase } = await requirePlatformAdmin();
  const paymentId = String(formData.get("payment_id") ?? "");
  if (!paymentId) redirect("/admin?error=Missing payment.");

  const { error } = await supabase.rpc("admin_reject_payment", { p_payment: paymentId });
  if (error) redirect(`/admin?error=${encodeURIComponent(error.message)}`);

  revalidatePath("/admin");
  redirect("/admin?done=rejected");
}

async function activateClinic(formData: FormData) {
  "use server";
  const { supabase } = await requirePlatformAdmin();

  const clinicId = String(formData.get("clinic_id") ?? "");
  const plan = String(formData.get("plan") ?? "");
  const months = Number(formData.get("months") ?? 0);
  const amount = Number(formData.get("amount") ?? 0) || 0;
  const reference = String(formData.get("reference") ?? "").trim() || null;

  if (!clinicId) redirect("/admin?error=Missing clinic.");
  if (!["solo", "clinic", "multi"].includes(plan)) redirect("/admin?error=Pick a valid plan.");
  if (!Number.isInteger(months) || months < 1 || months > 120) {
    redirect("/admin?error=Months must be between 1 and 120.");
  }
  if (!(amount >= 0)) redirect("/admin?error=Amount must be zero or more.");

  const { error } = await supabase.rpc("admin_activate_clinic", {
    p_clinic: clinicId,
    p_plan: plan,
    p_months: months,
    p_amount: amount,
    p_reference: reference,
    p_payment: null,
  });
  if (error) redirect(`/admin?error=${encodeURIComponent(error.message)}`);

  revalidatePath("/admin");
  redirect("/admin?done=activated");
}

async function setClinicStatus(formData: FormData) {
  "use server";
  const { supabase } = await requirePlatformAdmin();
  const clinicId = String(formData.get("clinic_id") ?? "");
  const status = String(formData.get("status") ?? "");
  if (!clinicId || !["expired", "cancelled"].includes(status)) {
    redirect("/admin?error=Invalid status change.");
  }

  const { error } = await supabase.rpc("admin_set_clinic_status", {
    p_clinic: clinicId,
    p_status: status,
  });
  if (error) redirect(`/admin?error=${encodeURIComponent(error.message)}`);

  revalidatePath("/admin");
  redirect("/admin?done=suspended");
}

async function adminSignOut() {
  "use server";
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}

const DONES: Record<string, string> = {
  approved: "Payment approved. The clinic is now active for the selected period.",
  rejected: "Payment marked as rejected.",
  activated: "Clinic plan activated.",
  suspended: "Clinic access has been paused.",
};

const dateFmt = new Intl.DateTimeFormat("en-IN", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "Asia/Kolkata",
});
const dateTimeFmt = new Intl.DateTimeFormat("en-IN", {
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Asia/Kolkata",
});
const inr = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 2,
});

const PAYMENT_STATUS: Record<string, string> = {
  pending: "bg-amber-50 text-amber-800",
  approved: "bg-brand-50 text-brand-800",
  rejected: "bg-red-50 text-red-700",
};

const PLAN_STATUS: Record<string, string> = {
  trialing: "bg-amber-50 text-amber-800",
  active: "bg-brand-50 text-brand-800",
  expired: "bg-red-50 text-red-700",
  cancelled: "bg-red-50 text-red-700",
};

export default async function AdminPage({
  searchParams,
}: {
  searchParams: Promise<{ done?: string; error?: string }>;
}) {
  const params = await searchParams;
  const { supabase, user } = await getSession();

  const { data: adminFlag, error: adminError } = await supabase.rpc("is_platform_admin");
  if (adminError || adminFlag !== true) {
    return (
      <main className="grid min-h-dvh place-items-center px-5">
        <div className="card max-w-md p-8 text-center">
          <h1 className="text-lg font-semibold">Admin access only</h1>
          <p className="mt-2 text-sm text-slate-500">
            This console is limited to platform administrators. You are signed in as{" "}
            <span className="font-medium text-slate-700">{user.email || "an unknown account"}</span>.
          </p>
          <Link href="/dashboard" className="btn-primary mt-5">
            Back to ClinicDesk
          </Link>
        </div>
      </main>
    );
  }

  const [{ data: clinicRows }, { data: paymentRows }] = await Promise.all([
    supabase.rpc("admin_list_clinics"),
    supabase.rpc("admin_list_payments"),
  ]);
  const clinics = (clinicRows as AdminClinic[] | null) ?? [];
  const payments = (paymentRows as AdminPayment[] | null) ?? [];
  const pending = payments.filter((p) => p.status === "pending");
  const reviewed = payments.filter((p) => p.status !== "pending").slice(0, 25);

  const withAccess = clinics.filter((c) => c.has_access).length;
  const locked = clinics.length - withAccess;

  return (
    <div className="min-h-dvh bg-slate-50">
      <header className="border-b border-slate-200/80 bg-white/85 backdrop-blur">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-2.5">
            <span className="grid size-9 place-items-center rounded-xl bg-gradient-to-br from-brand-600 to-emerald-500 text-white shadow-sm">
              <IconStethoscope className="size-5" />
            </span>
            <div>
              <p className="text-sm font-semibold tracking-tight">ClinicDesk Admin</p>
              <p className="text-[11px] text-slate-500">{user.email}</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Link href="/dashboard" className="btn-secondary py-2">
              Open dashboard
            </Link>
            <form action={adminSignOut}>
              <button
                type="submit"
                title="Sign out"
                className="grid size-9 place-items-center rounded-xl border border-slate-300 bg-white text-slate-500 transition hover:bg-slate-50"
              >
                <IconLogout />
              </button>
            </form>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 lg:py-8">
        <div className="mb-6">
          <p className="eyebrow mb-1">Platform</p>
          <h1 className="text-[26px] font-semibold leading-tight tracking-[-0.02em]">
            Payments &amp; clinics
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Confirm bank transfers and activate clinics. Match the UTR / transaction ID
            against your bank statement or the email at gdkntuneer@gmail.com before approving.
          </p>
        </div>

        {params.done && DONES[params.done] ? (
          <p className="mb-4 flex items-center gap-2 rounded-xl border border-brand-200 bg-brand-50 px-4 py-2.5 text-sm text-brand-800">
            <IconCheck className="size-4" />
            {DONES[params.done]}
          </p>
        ) : null}
        {params.error ? (
          <p className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-700">
            {params.error}
          </p>
        ) : null}

        <section className="mb-6 grid gap-3 sm:grid-cols-4">
          {[
            { label: "Clinics", value: clinics.length, icon: IconStethoscope },
            { label: "With access", value: withAccess, icon: IconCheck },
            { label: "Locked / expired", value: locked, icon: IconUsers },
            { label: "Pending payments", value: pending.length, icon: IconBell },
          ].map((stat) => (
            <div key={stat.label} className="card flex items-center gap-3 p-4">
              <span className="grid size-9 place-items-center rounded-xl bg-brand-50 text-brand-700">
                <stat.icon className="size-4" />
              </span>
              <div>
                <p className="text-xs font-medium text-slate-500">{stat.label}</p>
                <p className="text-xl font-semibold leading-none tabular-nums text-ink-900">
                  {stat.value}
                </p>
              </div>
            </div>
          ))}
        </section>

        <section className="card mb-6 overflow-hidden">
          <div className="border-b border-slate-100 px-5 py-4">
            <h2 className="text-sm font-semibold">Pending payments</h2>
            <p className="text-xs text-slate-500">
              {pending.length === 0
                ? "No payment submissions are waiting for confirmation."
                : "Check your bank statement, then approve to activate the clinic."}
            </p>
          </div>
          {pending.length > 0 ? (
            <ul className="divide-y divide-slate-100">
              {pending.map((p) => (
                <li key={p.id} className="px-5 py-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-ink-900">
                        {p.clinic_name}
                        <span className="ml-2 chip bg-amber-50 text-amber-800">pending</span>
                      </p>
                      <p className="mt-1 text-sm text-slate-600">
                        Requested: {PLAN_LABELS[p.plan] ?? p.plan}
                        {p.months ? ` · ${p.months} ${p.months === 1 ? "month" : "months"}` : ""}
                        {" · "}
                        {inr.format(Number(p.amount))}
                      </p>
                      <p className="mt-1 text-xs text-slate-500">
                        UTR / ref: <span className="font-medium text-slate-700">{p.reference}</span>
                        {" · "}submitted {dateTimeFmt.format(new Date(p.created_at))}
                        {p.submitted_email ? ` by ${p.submitted_email}` : ""}
                      </p>
                      {p.note ? (
                        <p className="mt-1 text-xs text-slate-500">Note: {p.note}</p>
                      ) : null}
                    </div>
                    <form action={rejectPayment}>
                      <input type="hidden" name="payment_id" value={p.id} />
                      <button
                        type="submit"
                        className="rounded-lg border border-red-200 bg-white px-2.5 py-1.5 text-xs font-medium text-red-600 transition hover:bg-red-50"
                      >
                        Reject
                      </button>
                    </form>
                  </div>
                  <form
                    action={approvePayment}
                    className="mt-3 flex flex-wrap items-end gap-2 rounded-xl bg-slate-50 p-3"
                  >
                    <input type="hidden" name="payment_id" value={p.id} />
                    <input type="hidden" name="clinic_id" value={p.clinic_id} />
                    <label className="block">
                      <span className="label mb-1 text-xs">Plan</span>
                      <select
                        name="plan"
                        defaultValue={p.plan}
                        className="input w-36 py-1.5 text-xs"
                      >
                        <option value="solo">Solo</option>
                        <option value="clinic">Clinic</option>
                        <option value="multi">Multi-clinic</option>
                      </select>
                    </label>
                    <label className="block">
                      <span className="label mb-1 text-xs">Months</span>
                      <input
                        type="number"
                        name="months"
                        min="1"
                        max="120"
                        required
                        defaultValue={p.months ?? 1}
                        className="input w-20 py-1.5 text-xs"
                      />
                    </label>
                    <label className="block">
                      <span className="label mb-1 text-xs">Amount (₹)</span>
                      <input
                        type="number"
                        name="amount"
                        min="0"
                        step="0.01"
                        defaultValue={Number(p.amount)}
                        className="input w-28 py-1.5 text-xs"
                      />
                    </label>
                    <label className="block min-w-[180px] flex-1">
                      <span className="label mb-1 text-xs">Reference</span>
                      <input
                        name="reference"
                        defaultValue={p.reference}
                        className="input py-1.5 text-xs"
                      />
                    </label>
                    <button type="submit" className="btn-primary py-1.5 text-xs">
                      Approve &amp; activate
                    </button>
                  </form>
                </li>
              ))}
            </ul>
          ) : null}
        </section>

        <section className="card mb-6 overflow-hidden">
          <div className="border-b border-slate-100 px-5 py-4">
            <h2 className="text-sm font-semibold">Clinics</h2>
            <p className="text-xs text-slate-500">
              {clinics.length} {clinics.length === 1 ? "clinic" : "clinics"} registered ·{" "}
              {withAccess} with access · {locked} locked
            </p>
          </div>
          {clinics.length === 0 ? (
            <p className="px-5 py-8 text-center text-sm text-slate-500">No clinics yet.</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {clinics.map((c) => (
                <li key={c.id} className="px-5 py-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-semibold text-ink-900">{c.name}</p>
                        <span className="chip bg-slate-100 text-slate-700">
                          {PLAN_LABELS[c.plan] ?? c.plan}
                        </span>
                        <span
                          className={`chip capitalize ${
                            PLAN_STATUS[c.plan_status] ?? "bg-slate-100 text-slate-600"
                          }`}
                        >
                          {c.plan_status}
                        </span>
                        <span
                          className={`chip ${
                            c.has_access
                              ? "bg-brand-50 text-brand-800"
                              : "bg-red-50 text-red-700"
                          }`}
                        >
                          {c.has_access ? "Access on" : "Locked"}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-slate-500">
                        {c.owner_name ? `${c.owner_name} · ` : ""}
                        {c.owner_email ?? "no owner email"}
                        {" · "}
                        {c.staff_count} active staff
                      </p>
                      <p className="mt-1 text-xs text-slate-500">
                        Created {dateFmt.format(new Date(c.created_at))}
                        {c.plan_status === "trialing" && c.trial_ends_at
                          ? ` · trial ends ${dateTimeFmt.format(new Date(c.trial_ends_at))}`
                          : ""}
                        {c.paid_until
                          ? ` · paid until ${dateTimeFmt.format(new Date(c.paid_until))}`
                          : ""}
                      </p>
                    </div>
                    {c.has_access ? (
                      <form action={setClinicStatus} className="flex items-center gap-1.5">
                        <input type="hidden" name="clinic_id" value={c.id} />
                        <input type="hidden" name="status" value="expired" />
                        <button
                          type="submit"
                          className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 transition hover:border-slate-300 hover:bg-slate-50"
                        >
                          Expire now
                        </button>
                      </form>
                    ) : null}
                  </div>
                  <form
                    action={activateClinic}
                    className="mt-3 flex flex-wrap items-end gap-2 rounded-xl bg-slate-50 p-3"
                  >
                    <input type="hidden" name="clinic_id" value={c.id} />
                    <label className="block">
                      <span className="label mb-1 text-xs">Plan</span>
                      <select
                        name="plan"
                        defaultValue={["solo", "clinic", "multi"].includes(c.plan) ? c.plan : "clinic"}
                        className="input w-36 py-1.5 text-xs"
                      >
                        <option value="solo">Solo</option>
                        <option value="clinic">Clinic</option>
                        <option value="multi">Multi-clinic</option>
                      </select>
                    </label>
                    <label className="block">
                      <span className="label mb-1 text-xs">Months</span>
                      <input
                        type="number"
                        name="months"
                        min="1"
                        max="120"
                        required
                        defaultValue={1}
                        className="input w-20 py-1.5 text-xs"
                      />
                    </label>
                    <label className="block">
                      <span className="label mb-1 text-xs">Amount (₹, optional)</span>
                      <input
                        type="number"
                        name="amount"
                        min="0"
                        step="0.01"
                        placeholder="0"
                        className="input w-28 py-1.5 text-xs"
                      />
                    </label>
                    <label className="block min-w-[160px] flex-1">
                      <span className="label mb-1 text-xs">Reference (optional)</span>
                      <input
                        name="reference"
                        placeholder="UTR / note"
                        className="input py-1.5 text-xs"
                      />
                    </label>
                    <button type="submit" className="btn-secondary py-1.5 text-xs">
                      Activate / renew
                    </button>
                  </form>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="card overflow-hidden">
          <div className="border-b border-slate-100 px-5 py-4">
            <h2 className="text-sm font-semibold">Recent reviewed payments</h2>
            <p className="text-xs text-slate-500">
              Audit trail of confirmed and rejected transfers (latest 25).
            </p>
          </div>
          {reviewed.length === 0 ? (
            <p className="px-5 py-8 text-center text-sm text-slate-500">
              Nothing reviewed yet.
            </p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {reviewed.map((p) => (
                <li key={p.id} className="flex flex-wrap items-center gap-3 px-5 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-ink-900">
                      {p.clinic_name} · {PLAN_LABELS[p.plan] ?? p.plan}
                      {p.months ? ` · ${p.months} ${p.months === 1 ? "month" : "months"}` : ""}
                      {" · "}
                      {inr.format(Number(p.amount))}
                    </p>
                    <p className="truncate text-xs text-slate-500">
                      Ref {p.reference} · submitted {dateFmt.format(new Date(p.created_at))}
                      {p.period_end
                        ? ` · active until ${dateFmt.format(new Date(p.period_end))}`
                        : ""}
                    </p>
                  </div>
                  <span
                    className={`chip capitalize ${
                      PAYMENT_STATUS[p.status] ?? "bg-slate-100 text-slate-600"
                    }`}
                  >
                    {p.status}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </main>
    </div>
  );
}
