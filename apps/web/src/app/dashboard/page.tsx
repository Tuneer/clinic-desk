import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

type Membership = {
  role: "owner" | "doctor" | "receptionist";
  clinics: { name: string } | null;
};

const MODULES = [
  { name: "Patients", note: "Registry, search, CSV import", status: "Next" },
  { name: "Appointments", note: "Day calendar, queue, reminders", status: "Next" },
  { name: "Visits & Rx", note: "Notes and prescription PDF", status: "Planned" },
  { name: "Billing", note: "Invoices, payments, dues", status: "Planned" },
  { name: "Reports", note: "Daily collections, pending dues", status: "Planned" },
  { name: "Settings", note: "Clinic profile, staff, tax", status: "Planned" },
];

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

  async function signOut() {
    "use server";
    const supabase = await createClient();
    await supabase.auth.signOut();
    redirect("/login");
  }

  return (
    <div className="min-h-dvh">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="grid size-9 place-items-center rounded-xl bg-teal-700 text-sm font-bold text-white">
              C
            </div>
            <div>
              <p className="text-sm font-semibold leading-tight">ClinicDesk</p>
              <p className="text-xs text-slate-500">
                {membership?.clinics?.name ?? "No clinic yet"}
              </p>
            </div>
          </div>
          <form action={signOut}>
            <button
              type="submit"
              className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
            >
              Sign out
            </button>
          </form>
        </div>
      </header>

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
              {MODULES.map((m) => (
                <div
                  key={m.name}
                  className="rounded-xl border border-slate-200 bg-white p-5"
                >
                  <div className="flex items-center justify-between">
                    <p className="font-medium">{m.name}</p>
                    <span
                      className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                        m.status === "Next"
                          ? "bg-teal-50 text-teal-800"
                          : "bg-slate-100 text-slate-500"
                      }`}
                    >
                      {m.status}
                    </span>
                  </div>
                  <p className="mt-1 text-sm text-slate-500">{m.note}</p>
                </div>
              ))}
            </div>
          </>
        )}
      </main>
    </div>
  );
}
