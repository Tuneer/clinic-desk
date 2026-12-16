#!/usr/bin/env node
// Resets the ClinicDesk demo clinic to a clean, presentable state.
//
// Usage:
//   SUPABASE_SECRET_KEY=sb_secret_... node scripts/reset-demo.mjs          # dry run
//   SUPABASE_SECRET_KEY=sb_secret_... node scripts/reset-demo.mjs --apply  # wipe + reseed
//
// Optional env:
//   SUPABASE_URL        defaults to NEXT_PUBLIC_SUPABASE_URL in apps/web/.env.local
//   DEMO_EMAIL          defaults to demo@clinicdesk.in (also used as the clinic
//                       and patient email so demo reminder emails land somewhere real)
//   DEMO_PASSWORD       only needed when the demo auth user has to be created
//
// The secret key is never printed. Use the Supabase dashboard: Project
// Settings -> API keys -> secret key.

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const apply = process.argv.includes("--apply");

function readEnvLocal() {
  try {
    const text = readFileSync(join(root, "apps/web/.env.local"), "utf8");
    return Object.fromEntries(
      text
        .split("\n")
        .map((line) => line.trim())
        .filter((line) => line && !line.startsWith("#") && line.includes("="))
        .map((line) => {
          const i = line.indexOf("=");
          return [line.slice(0, i), line.slice(i + 1)];
        }),
    );
  } catch {
    return {};
  }
}

const envLocal = readEnvLocal();
const url = (process.env.SUPABASE_URL ?? envLocal.NEXT_PUBLIC_SUPABASE_URL ?? "").replace(/\/$/, "");
const secret = process.env.SUPABASE_SECRET_KEY ?? "";
const demoEmail = process.env.DEMO_EMAIL ?? "demo@clinicdesk.in";
const demoPassword = process.env.DEMO_PASSWORD ?? "";

if (!url) {
  console.error("Missing SUPABASE_URL (or NEXT_PUBLIC_SUPABASE_URL in apps/web/.env.local).");
  process.exit(1);
}

const IST_OFFSET = "+05:30";
const todayIst = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
const at = (time) => new Date(`${todayIst}T${time}:00${IST_OFFSET}`).toISOString();

const plan = {
  clinic: {
    name: "Asha Family Clinic",
    phone: "9845012300",
    email: demoEmail,
    address: "12, 4th Cross, Jayanagar, Bengaluru 560041",
    gstin: "29ABCDE1234F1Z5",
    invoice_prefix: "INV",
    default_tax_rate: 0,
    reminder_hours_before: 24,
  },
  patients: [
    { full_name: "Ravi Kumar", phone: "9845012345", gender: "male", address: "5, 9th Main, Jayanagar, Bengaluru", notes: "Hypertension, on amlodipine 5 mg." },
    { full_name: "Meena Iyer", phone: "9845012346", gender: "female", address: "44, 3rd Block, Koramangala, Bengaluru", notes: null },
    { full_name: "Arjun Reddy", phone: "9845012347", gender: "male", address: "18, 1st Phase, JP Nagar, Bengaluru", notes: "Old knee injury, physiotherapy advised." },
    { full_name: "Fatima Noor", phone: "9845012348", gender: "female", address: "7, Mosque Road, Frazer Town, Bengaluru", notes: null },
    { full_name: "Suresh Patil", phone: "9845012349", gender: "male", address: "23, Gandhi Bazaar, Basavanagudi, Bengaluru", notes: null },
    { full_name: "Ananya Rao", phone: "9845012350", gender: "female", address: "31, HSR Layout Sector 2, Bengaluru", notes: null },
  ],
  appointments: [
    { patient: "Ravi Kumar", time: "09:30", duration: 15, status: "confirmed", reason: "Fever, 2 days" },
    { patient: "Meena Iyer", time: "10:00", duration: 15, status: "booked", reason: "Follow-up" },
    { patient: "Arjun Reddy", time: "11:15", duration: 20, status: "checked_in", reason: "Knee pain" },
    { patient: "Fatima Noor", time: "12:00", duration: 15, status: "booked", reason: "Skin allergy" },
    { patient: "Ananya Rao", time: "14:30", duration: 15, status: "booked", reason: null },
  ],
  invoices: [
    {
      patient: "Ravi Kumar",
      no: "INV-00001",
      items: [
        { kind: "consultation", description: "Consultation", qty: 1, price: 500 },
      ],
      paid: [{ amount: 500, method: "cash", reference: null }],
    },
    {
      patient: "Meena Iyer",
      no: "INV-00002",
      items: [
        { kind: "consultation", description: "Consultation", qty: 1, price: 400 },
        { kind: "medicine", description: "Iron + folic acid (1 month)", qty: 1, price: 70 },
      ],
      paid: [{ amount: 200, method: "upi", reference: "UPI-8842" }],
    },
    {
      patient: "Arjun Reddy",
      no: "INV-00003",
      items: [
        { kind: "consultation", description: "Consultation", qty: 1, price: 500 },
        { kind: "procedure", description: "Knee dressing", qty: 1, price: 300 },
      ],
      paid: [{ amount: 800, method: "card", reference: null }],
    },
  ],
  visits: [
    {
      patient: "Ravi Kumar",
      chief_complaint: "Fever for 2 days, mild cough",
      examination: "Temp 100.4 F, BP 120/80, chest clear",
      diagnosis: "Acute viral fever",
      advice: "Rest, plenty of fluids, light diet",
      follow_up_date: "+3d",
      rx: [
        { drug_name: "Paracetamol 650", dosage: "650 mg", frequency: "1-1-1 after food", duration_days: 3, instructions: "After food" },
        { drug_name: "Cetirizine 10", dosage: "10 mg", frequency: "0-0-1", duration_days: 5, instructions: "At bedtime" },
      ],
    },
    {
      patient: "Meena Iyer",
      chief_complaint: "Fatigue and dizziness for 2 weeks",
      examination: "Pale conjunctiva, BP 110/70, Hb 9.8 g/dL",
      diagnosis: "Iron deficiency anaemia",
      advice: "Iron rich diet, take tablets after meals",
      follow_up_date: "+14d",
      rx: [
        { drug_name: "Ferrous ascorbate + Folic acid", dosage: "100 mg", frequency: "1-0-0 after food", duration_days: 30, instructions: "Avoid tea/coffee within 1 hour" },
      ],
    },
    {
      patient: "Arjun Reddy",
      chief_complaint: "Right knee pain after twisting injury",
      examination: "Mild swelling, no deformity, stable ligaments",
      diagnosis: "Knee sprain",
      advice: "Ice pack, avoid squatting and stairs for a week",
      follow_up_date: "+7d",
      rx: [
        { drug_name: "Aceclofenac 100 + Paracetamol 325", dosage: "1 tab", frequency: "1-0-1 after food", duration_days: 5, instructions: "After food" },
      ],
    },
  ],
  reminders: [
    { patient: "Ravi Kumar", time: "09:30", status: "sent" },
    { patient: "Meena Iyer", time: "10:00", status: "pending" },
    { patient: "Arjun Reddy", time: "11:15", status: "pending" },
    { patient: "Fatima Noor", time: "12:00", status: "pending" },
    { patient: "Ananya Rao", time: "14:30", status: "pending" },
  ],
};

function istDatePlusDays(days) {
  const base = new Date(`${todayIst}T00:00:00${IST_OFFSET}`);
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(
    new Date(base.getTime() + days * 86_400_000),
  );
}

function printPlan() {
  console.log(`Target : ${url}`);
  console.log(`User   : ${demoEmail}`);
  console.log(`Mode   : ${apply ? "APPLY (destructive)" : "dry run"}`);
  console.log("");
  console.log(`1. Find or create auth user ${demoEmail}`);
  console.log("2. Delete every clinic owned by that user (cascades patients, appointments, invoices, payments)");
  console.log(`3. Recreate "${plan.clinic.name}" with owner membership and invoice counter at 4`);
  console.log(`4. Insert ${plan.patients.length} patients`);
  console.log(`5. Insert ${plan.appointments.length} appointments for today (IST)`);
  console.log(`6. Insert ${plan.invoices.length} invoices with items and payments`);
  console.log(`7. Insert ${plan.visits.length} visits with prescriptions`);
  console.log(
    `8. Insert ${plan.reminders.length} email reminders (1 marked sent, rest pending)`,
  );
  console.log("");
}

if (!apply) {
  printPlan();
  console.log("Dry run only. Re-run with --apply to reset the demo data.");
  process.exit(0);
}

if (!secret) {
  console.error("Missing SUPABASE_SECRET_KEY. Export the secret key, then re-run.");
  process.exit(1);
}

const headers = {
  apikey: secret,
  Authorization: `Bearer ${secret}`,
  "Content-Type": "application/json",
};

async function api(path, { method = "GET", body, prefer } = {}) {
  const res = await fetch(`${url}${path}`, {
    method,
    headers: { ...headers, ...(prefer ? { Prefer: prefer } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  if (!res.ok) {
    throw new Error(`${method} ${path} -> ${res.status}: ${text.slice(0, 300)}`);
  }
  return text ? JSON.parse(text) : null;
}

async function upsertDemoUser() {
  const list = await api("/auth/v1/admin/users?page=1&per_page=1000");
  const existing = (list.users ?? []).find(
    (u) => (u.email ?? "").toLowerCase() === demoEmail.toLowerCase(),
  );
  if (existing) return existing.id;
  if (!demoPassword) {
    throw new Error(
      `${demoEmail} does not exist and DEMO_PASSWORD is not set. Export DEMO_PASSWORD to create it.`,
    );
  }
  const created = await api("/auth/v1/admin/users", {
    method: "POST",
    body: {
      email: demoEmail,
      password: demoPassword,
      email_confirm: true,
      user_metadata: { full_name: "Dr. Asha Mehta" },
    },
  });
  return created.id;
}

function invoiceTotals(invoice) {
  const subtotal = invoice.items.reduce((s, i) => s + i.qty * i.price, 0);
  const paid = invoice.paid.reduce((s, p) => s + p.amount, 0);
  const status = paid <= 0 ? "unpaid" : paid + 0.005 < subtotal ? "partial" : "paid";
  return { subtotal, total: subtotal, paid, status };
}

async function main() {
  printPlan();

  const userId = await upsertDemoUser();
  console.log(`auth user ready: ${userId}`);

  const memberships = await api(
    `/rest/v1/clinic_members?user_id=eq.${userId}&select=clinic_id`,
  );
  for (const m of memberships) {
    await api(`/rest/v1/clinics?id=eq.${m.clinic_id}`, { method: "DELETE" });
    console.log(`deleted clinic ${m.clinic_id}`);
  }

  const now = new Date();
  const [clinic] = await api("/rest/v1/clinics", {
    method: "POST",
    body: {
      ...plan.clinic,
      plan: "clinic",
      plan_status: "active",
      trial_ends_at: new Date(now.getTime() + 14 * 86_400_000).toISOString(),
      paid_until: new Date(
        Date.UTC(now.getUTCFullYear() + 10, now.getUTCMonth(), now.getUTCDate()),
      ).toISOString(),
      activated_at: now.toISOString(),
    },
    prefer: "return=representation",
  });

  await api("/rest/v1/clinic_members", {
    method: "POST",
    body: { clinic_id: clinic.id, user_id: userId, role: "owner" },
  });
  await api("/rest/v1/clinic_counters", {
    method: "POST",
    body: { clinic_id: clinic.id, counter: "invoice", next_value: 4 },
  });

  const patients = await api("/rest/v1/patients", {
    method: "POST",
    body: plan.patients.map((p) => ({ ...p, clinic_id: clinic.id, email: demoEmail })),
    prefer: "return=representation",
  });
  const patientId = Object.fromEntries(patients.map((p) => [p.full_name, p.id]));
  console.log(`patients inserted: ${patients.length}`);

  const appointments = await api("/rest/v1/appointments", {
    method: "POST",
    body: plan.appointments.map((a) => ({
      clinic_id: clinic.id,
      patient_id: patientId[a.patient],
      doctor_id: userId,
      scheduled_at: at(a.time),
      duration_minutes: a.duration,
      status: a.status,
      reason: a.reason,
      created_by: userId,
    })),
    prefer: "return=representation",
  });
  console.log(`appointments inserted: ${appointments.length}`);

  for (const inv of plan.invoices) {
    const t = invoiceTotals(inv);
    const [row] = await api("/rest/v1/invoices", {
      method: "POST",
      body: {
        clinic_id: clinic.id,
        patient_id: patientId[inv.patient],
        invoice_no: inv.no,
        status: t.status,
        subtotal: t.subtotal,
        tax_rate: 0,
        tax_amount: 0,
        total: t.total,
        amount_paid: t.paid,
        created_by: userId,
      },
      prefer: "return=representation",
    });
    await api("/rest/v1/invoice_items", {
      method: "POST",
      body: inv.items.map((item, position) => ({
        invoice_id: row.id,
        clinic_id: clinic.id,
        position,
        kind: item.kind,
        description: item.description,
        qty: item.qty,
        unit_price: item.price,
      })),
    });
    if (inv.paid.length > 0) {
      await api("/rest/v1/payments", {
        method: "POST",
        body: inv.paid.map((p) => ({
          invoice_id: row.id,
          clinic_id: clinic.id,
          amount: p.amount,
          method: p.method,
          reference: p.reference,
          recorded_by: userId,
        })),
      });
    }
    console.log(`invoice ${inv.no} (${t.status})`);
  }

  for (const v of plan.visits) {
    const followedDays = Number(String(v.follow_up_date).replace(/[^0-9]/g, "")) || 7;
    const [visit] = await api("/rest/v1/visits", {
      method: "POST",
      body: {
        clinic_id: clinic.id,
        patient_id: patientId[v.patient],
        doctor_id: userId,
        chief_complaint: v.chief_complaint,
        examination: v.examination,
        diagnosis: v.diagnosis,
        advice: v.advice,
        follow_up_date: istDatePlusDays(followedDays),
      },
      prefer: "return=representation",
    });
    await api("/rest/v1/prescription_items", {
      method: "POST",
      body: v.rx.map((item, position) => ({
        visit_id: visit.id,
        clinic_id: clinic.id,
        position,
        ...item,
      })),
    });
    console.log(`visit for ${v.patient} (${v.rx.length} meds)`);
  }

  const apptByPatient = Object.fromEntries(
    appointments.map((a) => [a.patient_id, a]),
  );
  const patientPhone = Object.fromEntries(patients.map((p) => [p.id, p.phone]));
  await api("/rest/v1/reminders", {
    method: "POST",
    body: plan.reminders.map((r) => {
      const appt = apptByPatient[patientId[r.patient]];
      const apptTime = at(r.time);
      const sent = r.status === "sent";
      return {
        clinic_id: clinic.id,
        appointment_id: appt?.id ?? null,
        channel: "email",
        recipient_email: demoEmail,
        recipient_phone: patientPhone[patientId[r.patient]],
        template_key: "appointment_reminder",
        payload: {
          patient_name: r.patient,
          appointment_at: apptTime,
          message: `Hi ${r.patient}, this is a reminder for your appointment at ${clinic.name} today at ${r.time}. Reply to reschedule.`,
        },
        scheduled_at: new Date(new Date(apptTime).getTime() - 24 * 3_600_000).toISOString(),
        status: r.status,
        attempts: sent ? 1 : 0,
        provider_message_id: sent ? "seed-demo-sent" : null,
        sent_at: sent ? new Date().toISOString() : null,
      };
    }),
  });
  console.log(`reminders inserted: ${plan.reminders.length}`);

  console.log("");
  console.log("Demo data reset complete.");
}

main().catch((err) => {
  console.error(`Reset failed: ${err.message}`);
  process.exit(1);
});
