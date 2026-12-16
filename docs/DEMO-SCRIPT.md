# ClinicDesk — Sales Demo Script

A 10–12 minute walkthrough for showing ClinicDesk to a small clinic. Everything
below runs on the live demo clinic ("Asha Family Clinic") at
https://clinic-desk-web.vercel.app using the demo account credentials shared
separately (never commit or paste them in docs/chat).

## Before the call (30 seconds — nothing technical)

1. Open https://clinic-desk-web.vercel.app in Chrome and sign in with **your
   own** demo account. The dashboard "Today" should show 5 appointments. If it
   shows 0, open **Appointments** and pick the date that has the bookings —
   demo that day.
2. Keep a second tab on the landing page (https://clinic-desk-web.vercel.app,
   no login needed) for the pitch, features, pricing and FAQ a client can read
   later.
3. Keep the brochure PDF open so you can forward it after the call.

If the demo data looks stale or empty, message the admin — "please reset demo
data for my@email" — they refresh it in a minute. Salespeople never need
terminal commands, scripts, secret keys or status pages.

## Admin only — seeding & clearing demo data

Only the owner / technical contact runs this; the secret key stays on their
machine and is never shared. Check `/api/keepalive` returns `{"ok":true,...}`
first; if not, restore the Supabase project (free plan pauses after ~a week of
no activity). Then, in your own terminal:

```bash
cd clinic-desk
SUPABASE_SECRET_KEY=sb_secret_... node scripts/reset-demo.mjs --apply
```

Windows PowerShell:

```powershell
cd path\to\clinic-desk
$env:SUPABASE_SECRET_KEY = "sb_secret_..."
node scripts\reset-demo.mjs --apply
```

Salespeople with their own demo account: add
`DEMO_EMAIL=salesperson@example.com` (bash) or
`$env:DEMO_EMAIL = "salesperson@example.com"` (PowerShell). Their account
must already exist on the site. See `docs/SALES-KIT.md`.

## The story (say this first)

> "ClinicDesk is the front desk for a small clinic — patients, appointments,
> visit notes with prescriptions, billing with dues, and reminders. One calm
> screen for reception and the doctor, on web and Android. No training needed."

## Walkthrough

### 1. Dashboard (60 sec)

- Point out the four numbers: **Patients**, **Today**, **Collected today**,
  **Outstanding**.
- Today's schedule is the day's queue with status dots.
- "This is what the owner opens every morning."

### 2. Patients (60 sec)

- Open **Patients** → click **Ravi Kumar**.
- Three tabs: Appointments · Visits · Invoices; stat strip shows billed and
  outstanding at a glance.
- "Search by name or phone, history for every patient in one place."
- **Profile** tab shows contact details and clinical notes (allergies etc.).

### 3. Appointments + reminder (2 min)

- Go to **Appointments** (today's list: confirmed, booked, checked in).
- Click **Confirm** on Meena Iyer, **Check in** on a booked patient — status
  chips update instantly.
- **Book** a new appointment from the right-hand panel (patient, time, reason).
  - If the slot overlaps an existing one, ClinicDesk blocks it.
  - The booking automatically creates a reminder — say: "Reminders are queued
    the moment you book; nobody has to remember to send them."
- Every booked visit gets a **Visit** shortcut once the patient is checked in.

### 4. Visit notes + prescription (2 min)

- On an appointment click **Visit** (or patient → **Visits** → **Record
  visit**).
- Fill chief complaint, examination, diagnosis, advice, follow-up date, and
  1–3 medicines (name, dosage, frequency, days, instructions).
- **Save visit** → visit summary opens. Click **Print prescription** to show
  the clean print layout with clinic header and doctor signature line.
- "Doctors finish the consult with a printable prescription in seconds."

### 5. Billing (2.5 min)

- Go to **Billing**. Look at the three cards: Collected today, Outstanding,
  Invoices.
- Open **INV-00002** (Meena Iyer — partial payment). Show line items, tax,
  total, paid, due, payment history.
- Record the remaining payment (UPI, reference) → status flips to **Paid**
  and outstanding drops.
- Open **INV-00001** → click **Print / PDF** → browser print dialog → save as
  PDF or paper. "GSTIN and clinic address come from Settings."
- Create a new invoice: **New invoice**, pick a patient, add consultation +
  medicine rows, tax %, **Create invoice**.

### 6. Reminders (1 min)

- Go to **Reminders**. Show the queued WhatsApp-style messages with patient
  name, phone, appointment time and message preview.
- Click **Send due reminders** (or **Send now** on one row) — status flips to
  **Sent** with a mock message id.
- Be honest: "Sending is simulated in demo mode today. The queue is the same
  one we connect to a WhatsApp/SMS provider when you go live."
- Cancel an appointment on the Appointments page → its pending reminder turns
  **Cancelled** automatically.

### 7. Reports (45 sec)

- Go to **Reports**. Show collections today / this month, by payment mode
  (Cash / UPI / Card bars), billed this month, outstanding dues list and recent
  payments.
- "End of day: you know how much came in, by mode, and who still owes you."

### 8. Settings + staff (1 min)

- Go to **Settings**. Clinic name, phone, GSTIN, address — these appear on
  printed invoices/prescriptions.
- Invoice prefix, default tax %, reminder lead time (hours before appointment).
- **Staff**: add a colleague's email as Doctor or Receptionist. Colleagues
  first create an account on the sign-in page ("Create account"), then you add
  their email. You can change roles, disable or remove them instantly.
- "Only the owner can change settings or staff."

### 9. Android app (45 sec, if asked)

- Show the Flutter app on an Android phone/emulator: sign in with the same
  account → Patients, Appointments (day queue, status buttons, booking with
  reminder), Billing (invoices, record payment). Same data, same login.
- If asked about iPhone: the same Flutter app is being prepared for iOS; it
  is not available yet and there is no App Store listing.

## Handle the common questions

| Question | Answer |
| --- | --- |
| "Is my data separate from other clinics?" | Yes — row-level security on every table; no clinic can query another clinic's rows. |
| "Do reminders actually send today?" | Demo mode simulates sending. Going live means connecting a WhatsApp Business / SMS provider to the same reminder queue. |
| "Can my receptionist use it?" | Yes — roles: Owner (settings, staff, everything), Doctor, Receptionist. |
| "Does it work offline / on phone?" | Android app covers patients, appointments and billing; web covers everything including visits, reports and printing. An iPhone/iPad app is in progress from the same Flutter codebase — say it is coming, not available. |
| "What about GST?" | Add your GSTIN in Settings and set the default tax rate; invoices show tax split and print with GSTIN. |
| "Price / how do we pay?" | Solo ₹599 or Clinic ₹1,199 per clinic/month (GST extra), 14-day free trial. We send a secure payment link or UPI details on WhatsApp and activate the clinic the same day. |

## After the demo

- Send the brochure PDF, walkthrough video and landing page link the same day.
- If the demo data needs a refresh for the next call, ask the admin (see
  "Admin only" above) — salespeople don't run any scripts.
- When the clinic picks a plan: send the payment link/UPI details 1-to-1 on
  WhatsApp, activate the same day, send the GST receipt, and book a
  10-minute call to enter their first patients and staff.
- If a real clinic signs up: send them the landing page, let them create
  their account from **Start free trial**, then walk through **Settings**,
  staff, and the first booking. The full checklist is in `docs/SALES-KIT.md`.
