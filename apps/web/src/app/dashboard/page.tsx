import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import Link from "next/link";
import { AppHeader } from "@/components/app-header";
import { createClient } from "@/lib/supabase/server";

type Membership = {
  role: "owner" | "doctor" | "receptionist";
  clinics: { name: string } | null;
};

const MODULES = [
  { name: "Patients", note: "Registry, search, CSV import", status: "Ready", href: "/patients" },
  { name: "Appointments", note: "Day calendar, queue, reminders", status: "Ready", href: "/appointments" },
  { name: "Visits & Rx", note: "Notes and prescription PDF", status: "Planned", href: null },
  { name: "Billing", note: "Invoices, payments, dues", status: "Ready", href: "/billing" },
  { name: "Reports", note: "Daily collections, pending dues", status: "Planned", href: null },
  { name: "Settings", note: "Clinic profile, staff, tax", status: "Planned", href: null },
] as const;

export default async function DashboardPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/login");

  const { data } = await supabase
    .from("clinic_members")
    .select("role, clinics(name)")
    .eq("user_id", user.id)
    .eq("is_active", true)
    .maybeSingle();

  const membership = (data as unknown as Membership | null) ?? null;

  async function createClinic(formData: FormData) {
    "use server";
    const name = String(formData.get("name") ?? "").trim();
    if (name.length < 2) return;

    const supabase = await createClient();
    const { error } = await supabase.rpc("create_clinic", { p_name: name });
    if (error) throw new Error(error.message);

    revalidatePath("/dashboard");
  }

  const clinicName = membership?.clinics?.name ?? "No clinic yet";

  return (
    <div className="min-h-dvh">
      <AppHeader clinicName={clinicName} active="/dashboard" />

      <main className="mx-auto max-w-5xl px-6 py-10">
        {!membership ? (
          <div className="mx-auto max-w-md rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
            <h1 className="text-lg font-semibold">Create your clinic</h1>
            <p className="mt-1 text-sm text-slate-500">
              This becomes your workspace. You can invite staff after this
              step.
            </p>
            <form action={createClinic} className="mt-5 space-y-4">
              <label className="block">
                <span className="mb-1.5 block text-sm font-medium text-slate-700">
                  Clinic name
                </span>
                <input
                  name="name"
                  required
                  minLength={2}
                  placeholder="Asha Family Clinic"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20"
                />
              </label>
              <button
                type="submit"
                className="w-full rounded-lg bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-teal-800"
              >
                Create clinic
              </button>
            </form>
          </div>
        ) : (
          <>
            <div className="mb-8">
              <p className="text-sm font-medium text-teal-700">
                {membership.role === "owner"
                  ? "Owner workspace"
                  : membership.role === "doctor"
                    ? "Doctor workspace"
                    : "Reception workspace"}
              </p>
              <h1 className="mt-1 text-2xl font-semibold tracking-tight">
                {membership.clinics?.name ?? "Clinic"} dashboard
              </h1>
              <p className="mt-1 text-sm text-slate-500">
                Signed in as {user.email}. Modules activate as we build them.
              </p>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {MODULES.map((m) => {
                const body = (
                  <>
                    <div className="flex items-center justify-between">
                      <p className="font-medium">{m.name}</p>
                      <span
                        className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                          m.status === "Ready"
                            ? "bg-teal-50 text-teal-800"
                            : "bg-slate-100 text-slate-500"
                        }`}
                      >
                        {m.status}
                      </span>
                    </div>
                    <p className="mt-1 text-sm text-slate-500">{m.note}</p>
                  </>
                );
                return m.href ? (
                  <Link
                    key={m.name}
                    href={m.href}
                    className="rounded-xl border border-slate-200 bg-white p-5 transition hover:border-teal-600 hover:shadow-sm"
                  >
                    {body}
                  </Link>
                ) : (
                  <div
                    key={m.name}
                    className="rounded-xl border border-slate-200 bg-white p-5"
                  >
                    {body}
                  </div>
                );
              })}
            </div>
          </>
        )}
      </main>
    </div>
  );
}
