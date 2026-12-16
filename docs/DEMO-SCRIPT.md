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
must already exist on the site. The seeded clinic is on the Clinic plan (active
for 10 years) and the patient/clinic emails are set to `DEMO_EMAIL`, so demo
reminder emails arrive in that inbox. See `docs/SALES-KIT.md`.

**Confirming a clinic's payment:** sign in at
https://clinic-desk-web.vercel.app with **gdkntuneer@gmail.com** and open
**/admin**. Match the clinic's UTR / transaction ID against the bank statement
or the email they sent, then click **Approve & activate** (pick plan and
months; renewals extend from the current expiry). You can also activate or
expire any clinic manually there. The `/admin` link only appears for platform
admin emails.

## The story (say this first)

> "ClinicDesk is the front desk for a small clinic — patients, appointments,
> visit notes with prescriptions, billing with dues, and email reminders. One
> calm screen for reception and the doctor, on web and Android. No training
> needed."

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
- **Profile** tab shows contact details — including the patient's **email**,
  which is what appointment reminders are sent to — and clinical notes
  (allergies etc.).

### 3. Appointments + reminder (2 min)

- Go to **Appointments** (today's list: confirmed, booked, checked in).
- Click **Confirm** on Meena Iyer, **Check in** on a booked patient — status
  chips update instantly.
- **Book** a new appointment from the right-hand panel (patient, time, reason).
  - If the slot overlaps an existing one, ClinicDesk blocks it.
  - The booking automatically queues an email reminder — say: "Reminders are
    queued the moment you book for any patient with an email on file; nobody
    has to remember to send them."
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

- Go to **Reminders**. Show the email outbox: patient name, recipient email,
  appointment time and the message that will be sent.
- Click **Send due reminders** (or **Send now** on one row) — the email is
  sent for real and the row flips to **Sent** (or **Failed** with the reason,
  with a **Retry** button).
- Say: "Reminders go out as proper emails with your clinic's name; the
  patient's reply comes back to your clinic email from Settings. Sending
  happens when reception clicks Send due reminders or Send now — there is no
  background scheduler yet." The demo clinic's patient emails point to the
  demo inbox, so you can show the delivered email.
- Cancel an appointment on the Appointments page → its pending reminder turns
  **Cancelled** automatically.

### 7. Reports (45 sec)

- Go to **Reports**. Show collections today / this month, by payment mode
  (Cash / UPI / Card bars), billed this month, outstanding dues list and recent
  payments.
- "End of day: you know how much came in, by mode, and who still owes you."

### 8. Settings + staff (1 min)

- Go to **Settings**. Clinic name, phone, **email** (reply-to on reminder
  emails), GSTIN, address — these appear on printed invoices/prescriptions.
- Invoice prefix, default tax %, reminder lead time (hours before appointment).
- The **Plan & billing** card at the top shows the current plan, trial days
  left / expiry date and staff seats used, with a link to **Plan & billing**.
- **Staff**: add a colleague's email as Doctor or Receptionist. Colleagues
  first create an account on the sign-in page ("Create account"), then you add
  their email. You can change roles, disable or remove them instantly.
- "Only the owner can change settings or staff. Every new clinic starts with a
  14-day free trial with every feature; the trial allows 2 staff accounts,
  Solo allows 2, Clinic allows 5."

### 9. Plan & billing + how to pay (45 sec)

- Open **Plan & billing** (from Settings, or `yoursite/plan`). Show the
  current plan and expiry, the three plans, the **bank transfer details**
  (Account holder, Bank, Account number, IFSC), the three steps, the **I've
  paid** form (plan, period, amount, UTR / transaction ID) and payment
  history.
- Say: "There's no payment gateway to fight with — the owner transfers
  directly to our account and submits the UTR here, or emails the screenshot
  to gdkntuneer@gmail.com. We verify the transfer and the clinic activates
  with its new expiry date, usually the same day. 12 months costs 10 months'
  price, and prices exclude GST."
- Mention what happens at the end: "If the trial or a plan ends, the clinic
  keeps all its data but pauses — it shows only this billing screen (and a
  matching renewal screen on Android) until it's renewed."

### 10. Android app (45 sec, if asked)

- Show the Flutter app on an Android phone/emulator: sign in with the same
  account → Patients (with email), Appointments (day queue, status buttons,
  booking with an email reminder), Billing (invoices, record payment). Same
  data, same login.
- If asked about iPhone: the same Flutter app is being prepared for iOS; it
  is not available yet and there is no App Store listing.

## Handle the common questions

| Question | Answer |
| --- | --- |
| "Is my data separate from other clinics?" | Yes — row-level security on every table; no clinic can query another clinic's rows. |
| "Do reminders actually send today?" | Yes — as real emails (from the clinic's email in Settings, replies go there too). Booking queues the reminder; reception clicks "Send due reminders" on the Reminders page to send everything due, or "Send now" for one. There is no background scheduler yet, and patients without an email on file are skipped. |
| "Can my receptionist use it?" | Yes — roles: Owner (settings, staff, billing, everything), Doctor, Receptionist. |
| "Does it work offline / on phone?" | Android app covers patients, appointments and billing; web covers everything including visits, reports and printing. An iPhone/iPad app is in progress from the same Flutter codebase — say it is coming, not available. |
| "What about GST?" | Add your GSTIN in Settings and set the default tax rate; invoices show tax split and print with GSTIN. Plan prices exclude GST; mention it when sending payment details for a GST invoice. |
| "Price / how do we pay?" | 14-day free trial with every feature. After that: Solo ₹599 or Clinic ₹1,199 per clinic/month (GST extra), or Multi-clinic custom. Pay by bank transfer (NEFT/IMPS/UPI) to the account shown on the website / in Plan & billing, then submit the UTR in the app or email the screenshot to gdkntuneer@gmail.com. We activate the clinic as soon as the transfer is confirmed — usually the same day. 12 months costs 10 months' price. |
| "What happens after the 14-day trial?" | The clinic locks — all data is safe but read-only/blocked — and shows the Plan & billing screen (Android shows a renewal screen with bank details). Pay and it unlocks with every feature again. |
| "Can I change plans later?" | Yes — renew or upgrade from Plan & billing; the new plan's expiry extends from your current expiry date. |

## After the demo

- Send the brochure PDF, walkthrough video and landing page link the same day.
- If the demo data needs a refresh for the next call, ask the admin (see
  "Admin only" above) — salespeople don't run any scripts.
- When the clinic picks a plan: point them to the bank details on the landing
  page / in Plan & billing. They transfer and submit the UTR in the app (or
  email the screenshot / transaction ID to gdkntuneer@gmail.com); the owner
  verifies the transfer and approves the clinic in `/admin` the same day, then
  sends the GST receipt and books a 10-minute call to enter their first
  patients and staff.
- If a real clinic signs up: send them the landing page, let them create
  their account from **Start free trial**, then walk through **Settings**,
  staff, and the first booking. The full checklist is in `docs/SALES-KIT.md`.
