import Link from "next/link";
import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { revalidatePath } from "next/cache";
import { PageHeader } from "@/components/app-shell";
import { IconCheck } from "@/components/icons";
import { getSession } from "@/lib/clinic";
import {
  BANK,
  CONTACT_EMAIL,
  getPlanInfo,
  PLAN_LABELS,
  PLAN_PRICES,
  PLANS,
} from "@/lib/plan";

export const metadata: Metadata = { title: "Plan & billing — ClinicDesk" };

type PaymentRow = {
  id: string;
  plan: string;
  amount: number;
  reference: string;
  note: string | null;
  status: string;
  months: number | null;
  period_start: string | null;
  period_end: string | null;
  created_at: string;
};

const PAYMENT_STATUS: Record<string, string> = {
  pending: "bg-amber-50 text-amber-800",
  approved: "bg-brand-50 text-brand-800",
  rejected: "bg-red-50 text-red-700",
};

const FORM_ERRORS: Record<string, string> = {
  owner: "Only the clinic owner can submit payment details.",
  plan: "Pick a plan.",
  months: "Pick a period between 1 and 12 months.",
  amount: "Enter the amount you transferred.",
  reference: "Enter the UTR or transaction ID from your bank transfer.",
  save: "Could not submit the payment details. Try again.",
};

async function submitPayment(formData: FormData) {
  "use server";
  const { supabase, user, membership } = await getSession();
  if (!membership) redirect("/dashboard");
  if (membership.role !== "owner") redirect("/plan?error=owner#pay");

  const plan = String(formData.get("plan") ?? "");
  const months = Number(formData.get("months") ?? 1);
  const amount = Number(formData.get("amount") ?? 0);
  const reference = String(formData.get("reference") ?? "").trim();
  const note = String(formData.get("note") ?? "").trim() || null;

  if (!["solo", "clinic", "multi"].includes(plan)) redirect("/plan?error=plan#pay");
  if (!Number.isInteger(months) || months < 1 || months > 12) {
    redirect("/plan?error=months#pay");
  }
  if (!(amount >= 0) || amount > 100_000_000) redirect("/plan?error=amount#pay");
  if (reference.length < 4 || reference.length > 120) {
    redirect("/plan?error=reference#pay");
  }

  const { error } = await supabase.from("plan_payments").insert({
    clinic_id: membership.clinic_id,
    plan,
    months,
    amount,
    reference,
    note,
    status: "pending",
    submitted_by: user.id,
  });
  if (error) redirect("/plan?error=save#pay");

  revalidatePath("/plan");
  redirect("/plan?submitted=1#payments");
}

const dateFmt = new Intl.DateTimeFormat("en-IN", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "Asia/Kolkata",
});
const inr = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0,
});
const inrExact = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 2,
});

export default async function PlanPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; submitted?: string; pick?: string }>;
}) {
  const params = await searchParams;
  const { supabase, membership } = await getSession();
  if (!membership) redirect("/dashboard");

  const clinic = membership.clinics;
  const planInfo = getPlanInfo(clinic);
  const isOwner = membership.role === "owner";

  const [{ data: payData }, { data: memberData }] = await Promise.all([
    supabase
      .from("plan_payments")
      .select(
        "id, plan, amount, reference, note, status, months, period_start, period_end, created_at",
      )
      .eq("clinic_id", membership.clinic_id)
      .order("created_at", { ascending: false })
      .limit(20),
    supabase
      .from("clinic_members")
      .select("user_id")
      .eq("clinic_id", membership.clinic_id)
      .eq("is_active", true),
  ]);
  const payments = (payData as PaymentRow[] | null) ?? [];
  const activeStaff = memberData?.length ?? 0;
  const pendingCount = payments.filter((p) => p.status === "pending").length;

  const pick =
    typeof params.pick === "string" && ["solo", "clinic", "multi"].includes(params.pick)
      ? params.pick
      : null;
  const defaultPlan =
    pick ?? (["solo", "clinic", "multi"].includes(planInfo.plan) ? planInfo.plan : "clinic");
  const errorText = params.error ? FORM_ERRORS[params.error] ?? FORM_ERRORS.save : null;

  const statusLabel = {
    trialing: "Trial",
    active: "Active",
    expired: "Expired",
    cancelled: "Cancelled",
  }[planInfo.effectiveStatus];
  const statusTone =
    planInfo.effectiveStatus === "active"
      ? "bg-brand-50 text-brand-800"
      : planInfo.effectiveStatus === "trialing"
        ? "bg-amber-50 text-amber-800"
        : "bg-red-50 text-red-700";

  return (
    <>
      <PageHeader
        eyebrow="Subscription"
        title="Plan & billing"
        subtitle={
          planInfo.hasAccess
            ? "Your plan, payment details and upgrade options."
            : "Renew to unlock your clinic again — your data is safe."
        }
      />

      {!planInfo.hasAccess ? (
        <div className="mb-6 rounded-2xl border border-amber-200 bg-amber-50 px-5 py-4">
          <p className="text-sm font-semibold text-amber-900">
            {planInfo.rawStatus === "trialing"
              ? "Your free trial has ended"
              : "Your plan has ended"}
          </p>
          <p className="mt-1 text-sm leading-relaxed text-amber-800">
            Your patients, appointments, visits, invoices and reports are all safe — nothing
            has been deleted. Choose a plan below, pay by bank transfer and submit the
            reference. As soon as the payment is confirmed, your clinic unlocks with every
            feature.
          </p>
        </div>
      ) : null}

      {params.submitted ? (
        <p className="mb-4 rounded-xl border border-brand-200 bg-brand-50 px-4 py-2.5 text-sm text-brand-800">
          Payment details submitted. We&apos;ll verify the transfer and activate your plan —
          usually within a few hours.
        </p>
      ) : null}
      {errorText ? (
        <p className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-700">
          {errorText}
        </p>
      ) : null}
      {params.error === "owner" && !isOwner ? (
        <p className="mb-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-sm text-amber-800">
          Payment details can only be submitted by the clinic owner.
        </p>
      ) : null}

      <section className="card mb-6 flex flex-wrap items-center gap-4 px-5 py-4">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="chip bg-slate-100 text-slate-700">{planInfo.label}</span>
            <span className={`chip ${statusTone}`}>{statusLabel}</span>
            <span className="text-xs text-slate-500">{PLAN_PRICES[planInfo.plan]}</span>
          </div>
          <p className="mt-1.5 text-sm text-slate-600">
            {planInfo.effectiveStatus === "trialing"
              ? `${planInfo.daysLeft ?? 0} ${planInfo.daysLeft === 1 ? "day" : "days"} left in your free trial${
                  planInfo.endsAt ? ` · ends ${dateFmt.format(planInfo.endsAt)}` : ""
                }`
              : planInfo.effectiveStatus === "active"
                ? `Active${planInfo.endsAt ? ` until ${dateFmt.format(planInfo.endsAt)}` : ""}`
                : `Locked${planInfo.endsAt ? ` since ${dateFmt.format(planInfo.endsAt)}` : ""}`}
            {" · "}
            {activeStaff} of {planInfo.staffLimit ?? "unlimited"} staff seats used
          </p>
        </div>
        <Link href="/dashboard" className="btn-secondary py-2">
          Back to dashboard
        </Link>
      </section>

      <section className="grid gap-5 lg:grid-cols-3">
        {PLANS.map((plan) => (
          <div
            key={plan.key}
            className={`card flex flex-col p-6 ${plan.highlight ? "ring-2 ring-brand-600" : ""}`}
          >
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold text-ink-900">{plan.name}</h2>
              {plan.highlight ? (
                <span className="chip bg-brand-50 text-brand-700">Most popular</span>
              ) : null}
            </div>
            <p className="mt-1 text-sm text-ink-500">{plan.note}</p>
            <p className="mt-5 flex items-baseline gap-2">
              <span className="text-4xl font-semibold tracking-tight text-ink-900">
                {plan.price}
              </span>
              <span className="text-sm text-slate-500">{plan.period}</span>
            </p>
            <ul className="mt-5 flex-1 space-y-2.5 text-sm text-slate-700">
              {plan.features.map((f) => (
                <li key={f} className="flex items-start gap-2">
                  <span className="mt-0.5 grid size-4 shrink-0 place-items-center rounded-full bg-brand-100 text-brand-700">
                    <IconCheck className="size-2.5" />
                  </span>
                  {f}
                </li>
              ))}
            </ul>
            <a
              href={plan.key === "multi" ? "#bank" : `?pick=${plan.key}#pay`}
              className={`mt-6 w-full ${plan.highlight ? "btn-primary" : "btn-secondary"}`}
            >
              {plan.key === "multi"
                ? "Talk to us"
                : isOwner
                  ? `Pay ${plan.price}`
                  : `Choose ${plan.name}`}
            </a>
          </div>
        ))}
      </section>

      <section id="bank" className="card mt-6 p-6">
        <div className="grid gap-8 lg:grid-cols-2">
          <div>
            <h2 className="text-sm font-semibold">Pay by bank transfer</h2>
            <p className="mt-1 text-xs text-slate-500">
              NEFT, IMPS or UPI to the clinic account below.
            </p>
            <dl className="mt-4 overflow-hidden rounded-xl border border-slate-200">
              {[
                ["Account holder", BANK.holder],
                ["Bank", BANK.bank],
                ["Account number", BANK.account],
                ["IFSC", BANK.ifsc],
              ].map(([label, value], i) => (
                <div
                  key={label}
                  className={`flex items-center justify-between gap-4 px-4 py-3 ${
                    i > 0 ? "border-t border-slate-100" : ""
                  }`}
                >
                  <dt className="text-xs font-medium uppercase tracking-wide text-slate-400">
                    {label}
                  </dt>
                  <dd className="text-sm font-semibold tabular-nums text-ink-900">{value}</dd>
                </div>
              ))}
            </dl>
            <p className="mt-3 text-xs leading-relaxed text-slate-500">
              Prices exclude applicable GST. Paying for 12 months costs 10 months&apos; price
              (2 months free). Need a GST invoice? Mention it when you send the payment
              details.
            </p>
          </div>

          <div>
            <h2 className="text-sm font-semibold">After you transfer</h2>
            <ol className="mt-4 space-y-3.5 text-sm text-slate-600">
              {[
                "Transfer the plan amount to the account on the left — Solo ₹599/month, Clinic ₹1,199/month. Multi-clinic is billed annually; email us for a quote.",
                `Submit the "I've paid" form below with the UTR / transaction ID, or email your screenshot or transaction ID to ${CONTACT_EMAIL} with your clinic name.`,
                "We verify the payment and activate your plan — usually within a few hours. Your new plan and expiry date appear on this page.",
              ].map((step, i) => (
                <li key={step} className="flex gap-3">
                  <span className="grid size-6 shrink-0 place-items-center rounded-full bg-brand-50 text-xs font-semibold text-brand-800">
                    {i + 1}
                  </span>
                  <span className="leading-relaxed">
                    {step.split(CONTACT_EMAIL).map((part, idx, arr) => (
                      <span key={idx}>
                        {part}
                        {idx < arr.length - 1 ? (
                          <a
                            href={`mailto:${CONTACT_EMAIL}`}
                            className="font-medium text-brand-700 hover:underline"
                          >
                            {CONTACT_EMAIL}
                          </a>
                        ) : null}
                      </span>
                    ))}
                  </span>
                </li>
              ))}
            </ol>
            {pendingCount > 0 ? (
              <p className="mt-4 rounded-xl bg-amber-50 px-3.5 py-2.5 text-xs text-amber-800">
                {pendingCount === 1
                  ? "You have 1 payment awaiting confirmation."
                  : `You have ${pendingCount} payments awaiting confirmation.`}
              </p>
            ) : null}
          </div>
        </div>
      </section>

      <section id="pay" className="card mt-6 p-6">
        <h2 className="text-sm font-semibold">I&apos;ve paid</h2>
        {isOwner ? (
          <>
            <p className="mt-1 text-xs text-slate-500">
              Enter the transfer details so we can match your payment and unlock your clinic.
            </p>
            <form action={submitPayment} className="mt-4 grid gap-4 sm:grid-cols-2">
              <label className="block">
                <span className="label">
                  Plan <span className="text-red-500">*</span>
                </span>
                <select name="plan" defaultValue={defaultPlan} className="input">
                  <option value="solo">Solo — ₹599 / month</option>
                  <option value="clinic">Clinic — ₹1,199 / month</option>
                  <option value="multi">Multi-clinic — custom</option>
                </select>
              </label>
              <label className="block">
                <span className="label">
                  Period <span className="text-red-500">*</span>
                </span>
                <select name="months" defaultValue="1" className="input">
                  <option value="1">1 month</option>
                  <option value="3">3 months</option>
                  <option value="6">6 months</option>
                  <option value="12">12 months (2 months free)</option>
                </select>
              </label>
              <label className="block">
                <span className="label">
                  Amount transferred (₹) <span className="text-red-500">*</span>
                </span>
                <input
                  name="amount"
                  type="number"
                  min="0"
                  step="0.01"
                  required
                  placeholder="599"
                  className="input"
                />
              </label>
              <label className="block">
                <span className="label">
                  UTR / transaction ID <span className="text-red-500">*</span>
                </span>
                <input
                  name="reference"
                  required
                  minLength={4}
                  maxLength={120}
                  placeholder="e.g. 425913284712"
                  className="input"
                />
              </label>
              <label className="block sm:col-span-2">
                <span className="label">Note</span>
                <input
                  name="note"
                  placeholder="Anything we should know — e.g. paid from a different account"
                  className="input"
                />
              </label>
              <div className="flex flex-wrap items-center justify-between gap-3 sm:col-span-2">
                <p className="text-xs text-slate-400">
                  Solo ₹599/month · Clinic ₹1,199/month · 12 months = 10× monthly price ·
                  Multi-clinic billed annually.
                </p>
                <button type="submit" className="btn-primary">
                  Submit payment details
                </button>
              </div>
            </form>
          </>
        ) : (
          <p className="mt-2 rounded-xl bg-slate-50 px-3.5 py-2.5 text-xs text-slate-500">
            Only the clinic owner can submit payment details. Ask the clinic owner to upgrade
            or renew the plan.
          </p>
        )}
      </section>

      <section id="payments" className="card mt-6 overflow-hidden">
        <div className="border-b border-slate-100 px-5 py-4">
          <h2 className="text-sm font-semibold">Payment history</h2>
          <p className="text-xs text-slate-500">
            Transfers you&apos;ve submitted and their confirmation status.
          </p>
        </div>
        {payments.length === 0 ? (
          <p className="px-5 py-8 text-center text-sm text-slate-500">
            No payments submitted yet. After you transfer, fill in the form above.
          </p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {payments.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center gap-3 px-5 py-3.5">
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-ink-900">
                    {PLAN_LABELS[p.plan] ?? p.plan}
                    {p.months ? ` · ${p.months} ${p.months === 1 ? "month" : "months"}` : ""}
                    {" · "}
                    {inrExact.format(Number(p.amount))}
                  </p>
                  <p className="truncate text-xs text-slate-500">
                    Ref {p.reference} · submitted {dateFmt.format(new Date(p.created_at))}
                    {p.status === "approved" && p.period_end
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

      <p className="mt-6 text-center text-xs text-slate-400">
        Questions about billing? Email{" "}
        <a
          href={`mailto:${CONTACT_EMAIL}`}
          className="font-medium text-brand-700 hover:underline"
        >
          {CONTACT_EMAIL}
        </a>
        . Prices are in INR; plan amounts shown are {inr.format(599)} / {inr.format(1199)} per
        month excluding GST.
      </p>
    </>
  );
}
