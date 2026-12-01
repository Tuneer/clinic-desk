import { revalidatePath } from "next/cache";
import type { Metadata } from "next";
import { AppHeader } from "@/components/app-header";
import { requireClinic } from "@/lib/clinic";

export const metadata: Metadata = { title: "Patients — ClinicDesk" };

type Patient = {
  id: string;
  full_name: string;
  phone: string;
  gender: "male" | "female" | "other" | null;
  dob: string | null;
  created_at: string;
};

function cleanTerm(raw: string) {
  return raw.trim().replace(/[,()%_]/g, " ").slice(0, 60);
}

async function addPatient(formData: FormData) {
  "use server";
  const { supabase, user, membership } = await requireClinic();

  const fullName = String(formData.get("full_name") ?? "").trim();
  const phone = String(formData.get("phone") ?? "").trim();
  if (!fullName || !phone) return;

  const genderRaw = String(formData.get("gender") ?? "");
  const gender =
    genderRaw === "male" || genderRaw === "female" || genderRaw === "other"
      ? genderRaw
      : null;
  const dob = String(formData.get("dob") ?? "").trim() || null;
  const address = String(formData.get("address") ?? "").trim() || null;
  const notes = String(formData.get("notes") ?? "").trim() || null;

  const { error } = await supabase.from("patients").insert({
    clinic_id: membership.clinic_id,
    full_name: fullName,
    phone,
    gender,
    dob,
    address,
    notes,
    created_by: user.id,
  });
  if (error) throw new Error(error.message);

  revalidatePath("/patients");
}

export default async function PatientsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const { q } = await searchParams;
  const { supabase, membership } = await requireClinic();
  const clinicName = membership.clinics?.name ?? "Clinic";

  let query = supabase
    .from("patients")
    .select("id, full_name, phone, gender, dob, created_at")
    .eq("clinic_id", membership.clinic_id)
    .is("archived_at", null)
    .order("created_at", { ascending: false })
    .limit(100);

  const term = cleanTerm(q ?? "");
  if (term) {
    query = query.or(`full_name.ilike.%${term}%,phone.ilike.%${term}%`);
  }

  const { data: patients, error } = await query;
  const rows = (patients as Patient[] | null) ?? [];

  return (
    <div className="min-h-dvh">
      <AppHeader clinicName={clinicName} active="/patients" />
      <main className="mx-auto max-w-5xl px-6 py-8">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">Patients</h1>
            <p className="mt-1 text-sm text-slate-500">
              {rows.length} {rows.length === 1 ? "patient" : "patients"}
              {term ? ` matching “${term}”` : ""}
            </p>
          </div>
          <form className="flex gap-2" action="/patients">
            <input
              name="q"
              defaultValue={q ?? ""}
              placeholder="Search name or phone"
              className="w-56 rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20"
            />
            <button
              type="submit"
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
            >
              Search
            </button>
          </form>
        </div>

        <div className="grid gap-6 lg:grid-cols-3">
          <section className="lg:col-span-2">
            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
              {error ? (
                <p className="p-6 text-sm text-red-600">{error.message}</p>
              ) : rows.length === 0 ? (
                <p className="p-8 text-center text-sm text-slate-500">
                  No patients yet. Add the first one on the right.
                </p>
              ) : (
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                    <tr>
                      <th className="px-4 py-2.5 font-medium">Name</th>
                      <th className="px-4 py-2.5 font-medium">Phone</th>
                      <th className="px-4 py-2.5 font-medium">Gender</th>
                      <th className="px-4 py-2.5 font-medium">Added</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((p) => (
                      <tr
                        key={p.id}
                        className="border-b border-slate-100 last:border-0"
                      >
                        <td className="px-4 py-3 font-medium">{p.full_name}</td>
                        <td className="px-4 py-3 text-slate-600">{p.phone}</td>
                        <td className="px-4 py-3 capitalize text-slate-600">
                          {p.gender ?? "—"}
                        </td>
                        <td className="px-4 py-3 text-slate-500">
                          {new Date(p.created_at).toLocaleDateString("en-IN", {
                            day: "2-digit",
                            month: "short",
                            year: "numeric",
                          })}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </section>

          <section>
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <h2 className="font-semibold">Add patient</h2>
              <form action={addPatient} className="mt-4 space-y-3">
                <Field label="Full name" required>
                  <input
                    name="full_name"
                    required
                    minLength={2}
                    placeholder="Ravi Kumar"
                    className={inputCls}
                  />
                </Field>
                <Field label="Phone" required>
                  <input
                    name="phone"
                    required
                    inputMode="tel"
                    placeholder="98765 43210"
                    className={inputCls}
                  />
                </Field>
                <div className="grid grid-cols-2 gap-3">
                  <Field label="Gender">
                    <select name="gender" defaultValue="" className={inputCls}>
                      <option value="">—</option>
                      <option value="male">Male</option>
                      <option value="female">Female</option>
                      <option value="other">Other</option>
                    </select>
                  </Field>
                  <Field label="Date of birth">
                    <input type="date" name="dob" className={inputCls} />
                  </Field>
                </div>
                <Field label="Address">
                  <input name="address" placeholder="Area, city" className={inputCls} />
                </Field>
                <Field label="Notes">
                  <textarea name="notes" rows={2} className={inputCls} />
                </Field>
                <button
                  type="submit"
                  className="w-full rounded-lg bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-teal-800"
                >
                  Save patient
                </button>
              </form>
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}

const inputCls =
  "w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20";

function Field({
  label,
  required,
  children,
}: {
  label: string;
  required?: boolean;
  children: React.ReactNode;
}) {
  return (
    <label className="block">
      <span className="mb-1 block text-sm font-medium text-slate-700">
        {label}
        {required ? <span className="text-red-500"> *</span> : null}
      </span>
      {children}
    </label>
  );
}
