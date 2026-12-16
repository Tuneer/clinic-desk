import Link from "next/link";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { PageHeader } from "@/components/app-shell";
import { IconChevronLeft } from "@/components/icons";
import { requireClinic } from "@/lib/clinic";

export const metadata: Metadata = { title: "New patient — ClinicDesk" };

async function addPatient(formData: FormData) {
  "use server";
  const { supabase, user, membership } = await requireClinic();

  const fullName = String(formData.get("full_name") ?? "").trim();
  const phone = String(formData.get("phone") ?? "").trim();
  if (!fullName || !phone) redirect("/patients/new?error=missing");

  const emailRaw = String(formData.get("email") ?? "").trim().toLowerCase();
  if (emailRaw && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailRaw)) {
    redirect("/patients/new?error=email");
  }
  const email = emailRaw || null;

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
    email,
    gender,
    dob,
    address,
    notes,
    created_by: user.id,
  });
  if (error) redirect("/patients/new?error=save");

  revalidatePath("/patients");
  redirect("/patients");
}

export default async function NewPatientPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const { error } = await searchParams;
  const { user, membership } = await requireClinic();

  return (
    <>
      <Link
        href="/patients"
        className="mb-5 inline-flex items-center gap-1 text-sm font-medium text-slate-500 transition hover:text-slate-900"
      >
        <IconChevronLeft className="size-4" />
        Patients
      </Link>

      <div className="mx-auto max-w-2xl">
        <PageHeader
          eyebrow="Patient registry"
          title="Add patient"
          subtitle="Only name and phone are required — add an email to send appointment reminders."
        />

        <form action={addPatient} className="card p-6">
          {error ? (
            <p className="mb-4 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
              {error === "missing"
                ? "Name and phone are required."
                : error === "email"
                  ? "Enter a valid email address, or leave it blank."
                  : "Could not save the patient. Try again."}
            </p>
          ) : null}

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block sm:col-span-2">
              <span className="label">
                Full name <span className="text-red-500">*</span>
              </span>
              <input
                name="full_name"
                required
                minLength={2}
                autoFocus
                placeholder="Ravi Kumar"
                className="input"
              />
            </label>
            <label className="block">
              <span className="label">
                Phone <span className="text-red-500">*</span>
              </span>
              <input
                name="phone"
                required
                inputMode="tel"
                placeholder="98765 43210"
                className="input"
              />
            </label>
            <label className="block">
              <span className="label">Email</span>
              <input
                name="email"
                type="email"
                placeholder="patient@email.com"
                className="input"
              />
            </label>
            <label className="block">
              <span className="label">Gender</span>
              <select name="gender" defaultValue="" className="input">
                <option value="">Not specified</option>
                <option value="male">Male</option>
                <option value="female">Female</option>
                <option value="other">Other</option>
              </select>
            </label>
            <label className="block">
              <span className="label">Date of birth</span>
              <input type="date" name="dob" className="input" />
            </label>
            <label className="block sm:col-span-2">
              <span className="label">Address</span>
              <input name="address" placeholder="Area, city" className="input" />
            </label>
            <label className="block sm:col-span-2">
              <span className="label">Notes</span>
              <textarea
                name="notes"
                rows={3}
                placeholder="Allergies, chronic conditions, remarks…"
                className="input resize-none"
              />
            </label>
          </div>

          <div className="mt-6 flex items-center justify-end gap-2 border-t border-slate-100 pt-5">
            <Link href="/patients" className="btn-secondary">
              Cancel
            </Link>
            <button type="submit" className="btn-primary">
              Save patient
            </button>
          </div>
        </form>
      </div>
    </>
  );
}
