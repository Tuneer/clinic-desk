import Link from "next/link";
import type { Metadata } from "next";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { PageHeader } from "@/components/app-shell";
import { IconCheck } from "@/components/icons";
import { requireClinic } from "@/lib/clinic";
import { getPlanInfo, PLAN_PRICES } from "@/lib/plan";

export const metadata: Metadata = { title: "Settings — ClinicDesk" };

const ROLE_LABELS: Record<string, string> = {
  owner: "Owner",
  doctor: "Doctor",
  receptionist: "Receptionist",
};

type StaffRow = {
  user_id: string;
  role: string;
  is_active: boolean;
  created_at: string;
  profiles: { full_name: string; email: string | null } | null;
};

async function saveClinic(formData: FormData) {
  "use server";
  const { supabase, membership } = await requireClinic();
  if (membership.role !== "owner") redirect("/settings?error=forbidden");

  const name = String(formData.get("name") ?? "").trim();
  const phone = String(formData.get("phone") ?? "").trim() || null;
  const emailRaw = String(formData.get("email") ?? "").trim().toLowerCase();
  const address = String(formData.get("address") ?? "").trim() || null;
  const gstin = String(formData.get("gstin") ?? "").trim().toUpperCase() || null;
  const invoicePrefix = String(formData.get("invoice_prefix") ?? "").trim().toUpperCase() || "INV";
  const taxRate = Number(formData.get("default_tax_rate") ?? 0);
  const reminderHours = Math.round(Number(formData.get("reminder_hours_before") ?? 24));

  if (name.length < 2) redirect("/settings?error=name");
  if (emailRaw && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailRaw)) redirect("/settings?error=email");
  if (!/^[A-Z0-9]{1,8}$/.test(invoicePrefix)) redirect("/settings?error=prefix");
  if (!(taxRate >= 0 && taxRate <= 100)) redirect("/settings?error=tax");
  if (!(reminderHours >= 1 && reminderHours <= 168)) redirect("/settings?error=hours");

  const { error } = await supabase
    .from("clinics")
    .update({
      name,
      phone,
      email: emailRaw || null,
      address,
      gstin,
      invoice_prefix: invoicePrefix,
      default_tax_rate: taxRate,
      reminder_hours_before: reminderHours,
    })
    .eq("id", membership.clinic_id);
  if (error) redirect("/settings?error=save");

  revalidatePath("/settings");
  revalidatePath("/dashboard");
  redirect("/settings?saved=1");
}

async function addStaff(formData: FormData) {
  "use server";
  const { supabase, membership } = await requireClinic();
  if (membership.role !== "owner") redirect("/settings?error=forbidden");

  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const role = String(formData.get("role") ?? "receptionist");
  if (!email.includes("@")) redirect("/settings?staff=invalid_email");
  if (!["doctor", "receptionist"].includes(role)) redirect("/settings?staff=invalid_role");

  const { data, error } = await supabase.rpc("add_clinic_member_by_email", {
    p_clinic: membership.clinic_id,
    p_email: email,
    p_role: role,
  });
  if (error) redirect("/settings?staff=rpc");
  const result = (data as { status?: string; limit?: number } | null) ?? {};
  const status = result.status ?? "rpc";

  revalidatePath("/settings");
  if (status === "plan_limit") redirect(`/settings?staff=plan_limit&limit=${result.limit ?? 2}`);
  redirect(`/settings?staff=${status}`);
}

async function updateMemberRole(formData: FormData) {
  "use server";
  const { supabase, user, membership } = await requireClinic();
  if (membership.role !== "owner") redirect("/settings?error=forbidden");

  const userId = String(formData.get("user_id") ?? "");
  const role = String(formData.get("role") ?? "");
  if (userId === user.id) redirect("/settings?staff=self");
  if (!["doctor", "receptionist"].includes(role)) redirect("/settings?staff=invalid_role");

  const { data, error } = await supabase.rpc("clinic_set_member_role", {
    p_clinic: membership.clinic_id,
    p_user: userId,
    p_role: role,
  });
  if (error) redirect("/settings?staff=save");
  const status = (data as { status?: string } | null)?.status ?? "save";

  revalidatePath("/settings");
  redirect(`/settings?staff=${status === "ok" ? "updated" : status}`);
}

async function toggleMemberActive(formData: FormData) {
  "use server";
  const { supabase, user, membership } = await requireClinic();
  if (membership.role !== "owner") redirect("/settings?error=forbidden");

  const userId = String(formData.get("user_id") ?? "");
  const activate = String(formData.get("activate") ?? "") === "1";
  if (userId === user.id) redirect("/settings?staff=self");

  const { data, error } = await supabase.rpc("clinic_set_member_active", {
    p_clinic: membership.clinic_id,
    p_user: userId,
    p_active: activate,
  });
  if (error) redirect("/settings?staff=save");
  const result = (data as { status?: string; limit?: number } | null) ?? {};

  revalidatePath("/settings");
  if (result.status === "plan_limit") {
    redirect(`/settings?staff=plan_limit&limit=${result.limit ?? 2}`);
  }
  redirect(
    result.status === "ok"
      ? `/settings?staff=${activate ? "activated" : "deactivated"}`
      : `/settings?staff=${result.status ?? "save"}`,
  );
}

async function removeMember(formData: FormData) {
  "use server";
  const { supabase, user, membership } = await requireClinic();
  if (membership.role !== "owner") redirect("/settings?error=forbidden");

  const userId = String(formData.get("user_id") ?? "");
  if (userId === user.id) redirect("/settings?staff=self");

  const { data, error } = await supabase.rpc("clinic_remove_member", {
    p_clinic: membership.clinic_id,
    p_user: userId,
  });
  if (error) redirect("/settings?staff=save");
  const status = (data as { status?: string } | null)?.status ?? "save";

  revalidatePath("/settings");
  redirect(`/settings?staff=${status === "ok" ? "removed" : status}`);
}

const SAVED_ERRORS: Record<string, string> = {
  name: "Clinic name needs at least 2 characters.",
  email: "Enter a valid clinic email address, or leave it blank.",
  prefix: "Invoice prefix must be 1–8 letters or digits.",
  tax: "Default tax rate must be between 0 and 100.",
  hours: "Reminder lead time must be between 1 and 168 hours.",
  save: "Could not save. Try again.",
  forbidden: "Only the clinic owner can change settings.",
};

const STAFF_MESSAGES: Record<string, { tone: "ok" | "err"; text: string }> = {
  ok: { tone: "ok", text: "Staff member added." },
  not_found: {
    tone: "err",
    text: "No ClinicDesk account uses that email yet. Ask them to create an account first, then add them here.",
  },
  already_member: { tone: "err", text: "That person is already an active member of this clinic." },
  invalid_email: { tone: "err", text: "Enter a valid email address." },
  invalid_role: { tone: "err", text: "Pick a valid role." },
  forbidden: { tone: "err", text: "Only the clinic owner can manage staff." },
  self: { tone: "err", text: "You cannot change or remove your own owner access." },
  updated: { tone: "ok", text: "Role updated." },
  activated: { tone: "ok", text: "Staff access re-enabled." },
  deactivated: { tone: "ok", text: "Staff access disabled. They can no longer open this clinic." },
  removed: { tone: "ok", text: "Staff member removed." },
  subscription_inactive: {
    tone: "err",
    text: "Your trial or plan has ended. Renew in Plan & billing to make staff changes.",
  },
  rpc: {
    tone: "err",
    text: "Staff changes are unavailable right now — the latest database migration (0011) has not been applied yet.",
  },
  save: { tone: "err", text: "Could not update the staff member. Try again." },
};

export default async function SettingsPage({
  searchParams,
}: {
  searchParams: Promise<{
    saved?: string;
    staff?: string;
    error?: string;
    limit?: string;
  }>;
}) {
  const params = await searchParams;
  const { supabase, user, membership } = await requireClinic();
  const clinic = membership.clinics;
  const isOwner = membership.role === "owner";
  const planInfo = getPlanInfo(clinic);

  const [{ data: memberData }, { data: isAdminData }] = await Promise.all([
    supabase
      .from("clinic_members")
      .select("user_id, role, is_active, created_at, profiles(full_name, email)")
      .eq("clinic_id", membership.clinic_id)
      .order("created_at"),
    supabase.rpc("is_platform_admin"),
  ]);
  const isPlatformAdmin = isAdminData === true;

  const staff = ((memberData as unknown as StaffRow[] | null) ?? []).sort((a, b) =>
    a.role === "owner" ? -1 : b.role === "owner" ? 1 : 0,
  );
  const activeStaff = staff.filter((m) => m.is_active).length;

  const errorText = params.error ? SAVED_ERRORS[params.error] ?? SAVED_ERRORS.save : null;
  const limit = Number(params.limit ?? 0) || planInfo.staffLimit || 2;
  const staffMsg = params.staff
    ? params.staff === "plan_limit"
      ? {
          tone: "err" as const,
          text: `Your ${planInfo.label} plan allows up to ${limit} active staff accounts. Upgrade in Plan & billing to add more people.`,
        }
      : STAFF_MESSAGES[params.staff] ?? null
    : null;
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
        eyebrow="Workspace"
        title="Settings"
        subtitle="Clinic details, invoice defaults, plan and staff access."
      />

      {params.saved ? (
        <p className="mb-4 flex items-center gap-2 rounded-xl border border-brand-200 bg-brand-50 px-4 py-2.5 text-sm text-brand-800">
          <IconCheck className="size-4" />
          Clinic settings saved.
        </p>
      ) : null}
      {errorText ? (
        <p className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-700">
          {errorText}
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
              ? `${planInfo.daysLeft ?? 0} ${planInfo.daysLeft === 1 ? "day" : "days"} left in your free trial`
              : planInfo.effectiveStatus === "active"
                ? `Active${planInfo.endsAt ? ` until ${planInfo.endsAt.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" })}` : ""}`
                : "Plan inactive"}
            {" · "}
            {activeStaff} of {planInfo.staffLimit ?? "unlimited"} staff seats used
          </p>
        </div>
        <div className="flex items-center gap-2">
          {isPlatformAdmin ? (
            <Link href="/admin" className="btn-secondary py-2">
              Admin console
            </Link>
          ) : null}
          <Link href="/plan" className="btn-primary py-2">
            Plan &amp; billing
          </Link>
        </div>
      </section>

      <div className="grid items-start gap-6 lg:grid-cols-5">
        <form action={saveClinic} className="card p-6 lg:col-span-3">
          <div className="mb-5 flex items-start justify-between gap-4">
            <div>
              <h2 className="text-sm font-semibold">Clinic profile</h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Shown on printed invoices and prescription slips. The email is used as the
                reply-to on appointment reminder emails.
              </p>
            </div>
            {!isOwner ? (
              <span className="chip bg-slate-100 text-slate-500">Read only</span>
            ) : null}
          </div>

          <fieldset disabled={!isOwner} className="space-y-4">
            <label className="block">
              <span className="label">Clinic name</span>
              <input
                name="name"
                required
                minLength={2}
                defaultValue={clinic?.name ?? ""}
                className="input"
              />
            </label>
            <div className="grid gap-4 sm:grid-cols-3">
              <label className="block">
                <span className="label">Phone</span>
                <input
                  name="phone"
                  inputMode="tel"
                  defaultValue={clinic?.phone ?? ""}
                  placeholder="98450 12300"
                  className="input"
                />
              </label>
              <label className="block">
                <span className="label">Email</span>
                <input
                  name="email"
                  type="email"
                  defaultValue={clinic?.email ?? ""}
                  placeholder="clinic@email.com"
                  className="input"
                />
              </label>
              <label className="block">
                <span className="label">GSTIN</span>
                <input
                  name="gstin"
                  defaultValue={clinic?.gstin ?? ""}
                  placeholder="29ABCDE1234F1Z5"
                  className="input uppercase"
                />
              </label>
            </div>
            <label className="block">
              <span className="label">Address</span>
              <textarea
                name="address"
                rows={2}
                defaultValue={clinic?.address ?? ""}
                placeholder="Street, area, city, PIN"
                className="input resize-none"
              />
            </label>

            <div className="border-t border-slate-100 pt-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                Invoice &amp; reminder defaults
              </p>
              <div className="mt-3 grid gap-4 sm:grid-cols-3">
                <label className="block">
                  <span className="label">Invoice prefix</span>
                  <input
                    name="invoice_prefix"
                    maxLength={8}
                    defaultValue={clinic?.invoice_prefix ?? "INV"}
                    className="input uppercase"
                  />
                </label>
                <label className="block">
                  <span className="label">Default tax %</span>
                  <input
                    name="default_tax_rate"
                    type="number"
                    step="0.01"
                    min="0"
                    max="100"
                    defaultValue={Number(clinic?.default_tax_rate ?? 0)}
                    className="input"
                  />
                </label>
                <label className="block">
                  <span className="label">Remind before (hrs)</span>
                  <input
                    name="reminder_hours_before"
                    type="number"
                    min="1"
                    max="168"
                    defaultValue={clinic?.reminder_hours_before ?? 24}
                    className="input"
                  />
                </label>
              </div>
              <p className="mt-2 text-xs text-slate-400">
                New bookings schedule a reminder this many hours before the appointment.
              </p>
            </div>
          </fieldset>

          {isOwner ? (
            <div className="mt-6 flex items-center justify-end border-t border-slate-100 pt-5">
              <button type="submit" className="btn-primary">
                Save settings
              </button>
            </div>
          ) : (
            <p className="mt-5 rounded-xl bg-slate-50 px-3.5 py-2.5 text-xs text-slate-500">
              Only the clinic owner can edit these details.
            </p>
          )}
        </form>

        <section className="card p-6 lg:col-span-2">
          <h2 className="text-sm font-semibold">How invites work</h2>
          <ol className="mt-4 space-y-3.5 text-sm text-slate-600">
            {[
              "Your colleague creates an account on the sign-in page with the email you want to add.",
              "Add that email below as Doctor or Receptionist.",
              "They sign in and land straight in this clinic. Remove or disable them anytime.",
            ].map((step, i) => (
              <li key={step} className="flex gap-3">
                <span className="grid size-6 shrink-0 place-items-center rounded-full bg-brand-50 text-xs font-semibold text-brand-800">
                  {i + 1}
                </span>
                <span className="leading-relaxed">{step}</span>
              </li>
            ))}
          </ol>
          <p className="mt-5 rounded-xl bg-slate-50 px-3.5 py-3 text-xs leading-relaxed text-slate-500">
            Owners can edit settings and manage staff. Doctors and receptionists can run the
            front desk, patients, billing and reminders.
          </p>
        </section>
      </div>

      <section className="card mt-6 overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
          <div>
            <h2 className="text-sm font-semibold">Staff</h2>
            <p className="text-xs text-slate-500">
              {staff.length} {staff.length === 1 ? "person" : "people"} in this clinic
            </p>
          </div>
          {isOwner ? (
            <form action={addStaff} className="flex flex-wrap items-end gap-2">
              <label className="block">
                <span className="label mb-1 text-xs">Email</span>
                <input
                  type="email"
                  name="email"
                  required
                  placeholder="doctor@clinic.com"
                  className="input w-56 py-2"
                />
              </label>
              <label className="block">
                <span className="label mb-1 text-xs">Role</span>
                <select name="role" defaultValue="receptionist" className="input w-36 py-2">
                  <option value="receptionist">Receptionist</option>
                  <option value="doctor">Doctor</option>
                </select>
              </label>
              <button type="submit" className="btn-primary py-2">
                Add staff
              </button>
            </form>
          ) : null}
        </div>

        {staffMsg ? (
          <p
            className={`mx-5 mt-4 rounded-xl border px-4 py-2.5 text-sm ${
              staffMsg.tone === "ok"
                ? "border-brand-200 bg-brand-50 text-brand-800"
                : "border-red-200 bg-red-50 text-red-700"
            }`}
          >
            {staffMsg.text}
          </p>
        ) : null}

        <ul className="divide-y divide-slate-100">
          {staff.map((m) => {
            const name = m.profiles?.full_name || m.profiles?.email || "Team member";
            const isSelf = m.user_id === user.id;
            return (
              <li
                key={m.user_id}
                className="flex flex-wrap items-center gap-3 px-5 py-4"
              >
                <span className="grid size-9 shrink-0 place-items-center rounded-full bg-slate-100 text-xs font-semibold text-slate-600">
                  {(name || "?").slice(0, 2).toUpperCase()}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">
                    {name}
                    {isSelf ? <span className="ml-2 text-xs font-normal text-slate-400">(you)</span> : null}
                  </p>
                  <p className="truncate text-xs text-slate-500">
                    {m.profiles?.email ?? "—"}
                  </p>
                </div>

                {m.role === "owner" || !isOwner ? (
                  <div className="flex items-center gap-2">
                    <span className="chip bg-brand-50 text-brand-800">{ROLE_LABELS[m.role] ?? m.role}</span>
                    {!m.is_active ? (
                      <span className="chip bg-slate-100 text-slate-500">Disabled</span>
                    ) : null}
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center gap-2">
                    {!m.is_active ? (
                      <span className="chip bg-slate-100 text-slate-500">Disabled</span>
                    ) : null}
                    <form action={updateMemberRole} className="flex items-center gap-1.5">
                      <input type="hidden" name="user_id" value={m.user_id} />
                      <select
                        name="role"
                        defaultValue={m.role}
                        aria-label={`Role for ${name}`}
                        className="input w-36 py-1.5 text-xs"
                      >
                        <option value="receptionist">Receptionist</option>
                        <option value="doctor">Doctor</option>
                      </select>
                      <button
                        type="submit"
                        className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 transition hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900"
                      >
                        Save
                      </button>
                    </form>
                    <form action={toggleMemberActive}>
                      <input type="hidden" name="user_id" value={m.user_id} />
                      <input type="hidden" name="activate" value={m.is_active ? "0" : "1"} />
                      <button
                        type="submit"
                        className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 transition hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900"
                      >
                        {m.is_active ? "Disable" : "Enable"}
                      </button>
                    </form>
                    <form action={removeMember}>
                      <input type="hidden" name="user_id" value={m.user_id} />
                      <button
                        type="submit"
                        className="rounded-lg border border-red-200 bg-white px-2.5 py-1.5 text-xs font-medium text-red-600 transition hover:bg-red-50"
                      >
                        Remove
                      </button>
                    </form>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </section>
    </>
  );
}
