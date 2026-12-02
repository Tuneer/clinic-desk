import Link from "next/link";
import type { Metadata } from "next";
import { AppShell, PageHeader } from "@/components/app-shell";
import { IconPlus, IconSearch } from "@/components/icons";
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

const initialsOf = (name: string) =>
  name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join("");

export default async function PatientsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const { q } = await searchParams;
  const { supabase, user, membership } = await requireClinic();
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
    <AppShell
      clinicName={clinicName}
      userEmail={user.email ?? ""}
      role={membership.role}
      active="/patients"
    >
      <PageHeader
        eyebrow="Patient registry"
        title="Patients"
        subtitle={`${rows.length} ${rows.length === 1 ? "patient" : "patients"}${
          term ? ` matching “${term}”` : ""
        }`}
        actions={
          <>
            <form className="relative" action="/patients">
              <IconSearch className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
              <input
                name="q"
                defaultValue={q ?? ""}
                placeholder="Search name or phone"
                className="input w-56 pl-9"
              />
            </form>
            <Link href="/patients/new" className="btn-primary">
              <IconPlus className="size-3.5" />
              Add patient
            </Link>
          </>
        }
      />

      <div className="card overflow-hidden">
        {error ? (
          <p className="p-6 text-sm text-red-600">{error.message}</p>
        ) : rows.length === 0 ? (
          <div className="px-6 py-16 text-center">
            <div className="mx-auto grid size-12 place-items-center rounded-2xl bg-slate-100 text-slate-400">
              <IconSearch className="size-5" />
            </div>
            <p className="mt-4 text-sm font-medium text-slate-700">
              {term ? "No patients match that search" : "No patients yet"}
            </p>
            <p className="mt-1 text-sm text-slate-500">
              {term
                ? "Try a different name or phone number."
                : "Add your first patient to start booking visits."}
            </p>
            {!term ? (
              <Link href="/patients/new" className="btn-primary mt-5">
                <IconPlus className="size-3.5" />
                Add patient
              </Link>
            ) : null}
          </div>
        ) : (
          <table className="w-full">
            <thead className="border-b border-slate-100 bg-slate-50/60">
              <tr>
                <th className="th">Patient</th>
                <th className="th">Phone</th>
                <th className="th">Gender</th>
                <th className="th">Added</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((p) => (
                <tr key={p.id} className="transition hover:bg-slate-50/60">
                  <td className="td">
                    <Link
                      href={`/patients/${p.id}`}
                      className="flex items-center gap-3 group"
                    >
                      <span className="grid size-9 shrink-0 place-items-center rounded-full bg-brand-50 text-xs font-semibold text-brand-800">
                        {initialsOf(p.full_name)}
                      </span>
                      <span className="font-medium text-ink-900 transition group-hover:text-brand-800">
                        {p.full_name}
                      </span>
                    </Link>
                  </td>
                  <td className="td tabular-nums text-slate-600">{p.phone}</td>
                  <td className="td">
                    <span className="chip bg-slate-100 capitalize text-slate-600">
                      {p.gender ?? "—"}
                    </span>
                  </td>
                  <td className="td tabular-nums text-slate-500">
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
    </AppShell>
  );
}
