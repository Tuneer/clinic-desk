# ClinicDesk — Sales & Client Onboarding Kit

For salespeople and for onboarding a paying clinic. The live product is at
https://clinic-desk-web.vercel.app — the root URL is now a public landing page
(features, pricing, FAQ, free-trial signup) that can be shared with clients
without sharing any login.

## What you are selling

**One-liner:** ClinicDesk is the front desk for a small clinic — patients,
appointments, visit notes with printable prescriptions, GST-ready billing with
dues, email reminders and daily collection reports. Web dashboard, Android app,
and an iPhone/iPad app in progress from the same Flutter codebase.

**Best fit:** single-doctor to 5-staff clinics, physiotherapy/dental/general
OPD, any clinic that runs on a paper appointment diary + billing book.

**Live today (safe to demo):**

- Patient registry with search and full history (appointments, visits, invoices, profile notes) — patient email is used for reminders
- Day queue: book, confirm, check in, complete, cancel; overlapping slots blocked
- Visit notes + medicine prescription with printable letterhead summary
- Invoices with line items, tax, part payments, dues, printable GSTIN invoice
- Email reminders: queued automatically when you book for a patient with an email; outbox on the Reminders page sends due reminders or single ones and retries failures; cancelling an appointment cancels its pending reminder
- Plans & billing: 14-day free trial with every feature and 2 staff accounts; Solo (₹599, 2 accounts), Clinic (₹1,199, 5 accounts), Multi-clinic (custom, unlimited). Bank transfer details, "I've paid" form with UTR, payment history; the clinic locks (data stays safe) when the trial/plan ends
- Platform admin console (`/admin`, owner email worktuneer@gmail.com): confirm a bank transfer and activate/renew a clinic in one click
- Reports: collections today/this month by payment mode, billed, outstanding, recent payments
- Settings + staff: clinic profile (incl. email), invoice prefix, default tax, reminder lead time, owner-managed staff roles with plan seat limits
- Roles: Owner, Doctor, Receptionist — data isolated per clinic by row-level security
- Android app: sign in, patients (with email), appointments (queue + booking + email reminder), billing (invoices, record payment); shows a renewal screen with bank details when the trial/plan ends
- Landing page: features, pricing, "How to pay" bank details, FAQ, contact email (worktuneer@gmail.com)

**Not live yet (be honest — do not over-promise):**

- Reminder emails are sent when you press **Send due reminders** or **Send now** on the Reminders page — there is no background scheduler yet, and patients without an email on file get no reminder. Delivery is real email over Gmail SMTP.
- Visit notes, reports and printing are on the web app; Android covers patients, appointments and billing.
- Plan payment is by bank transfer and manual confirmation (no online card/UPI checkout): the client transfers, submits the UTR in the app or emails it, and the owner approves it in `/admin`.
- No iPhone app or Play Store listing yet — Android is installed from an APK shared by the team.
- No data import from other software yet (clients add patients in the app; offer help with the first batch).
- No lab, inventory, insurance claims or multi-branch switching (multi-clinic plans are handled manually).

## Pricing (suggested — edit to taste)

The landing page and `/plan` page show the same plans from
`apps/web/src/lib/plan.ts`; edit that file if you change them.

| Plan | Suggested price | Staff accounts | For |
| --- | --- | --- | --- |
| Free trial | ₹0 for 14 days | 2 | Evaluate every feature, no card |
| Solo | ₹599 / clinic / month | 2 (1 doctor + 1 front desk) | Single-doctor clinic |
| Clinic | ₹1,199 / clinic / month | Up to 5 | Growing clinic with a team |
| Multi-clinic | Custom | Unlimited | Multiple branches, onboarding + training |

- Trial: 14 days with every feature unlocked and 2 staff accounts. When the
  trial or plan ends the clinic keeps all its data but locks — the web app
  shows only **Plan & billing** and the Android app shows a renewal screen
  until the clinic is activated again.
- Annual option: 12 months costs 10 months' price (2 months free).
- How clients pay: direct bank transfer to the account published on the
  landing page and in **Plan & billing** —
  **Account holder:** Mr. Babu Rao Mahatpure · **Bank:** IDFC First Bank ·
  **Account number:** 10071139253 · **IFSC:** IDFB0041381.
  The clinic then submits the UTR / transaction ID in **Plan & billing → I've
  paid**, or emails the screenshot / transaction ID to
  **worktuneer@gmail.com** with the clinic name. You verify the transfer in
  your bank statement and approve it in `/admin` (plan + months) — the clinic
  activates immediately with an expiry date, and you send a GST invoice/receipt.
  Publish only those four bank fields; never share the PAN, addresses or phone
  numbers printed on the bank PDF.
- Prices exclude applicable taxes (add GST on top as applicable).

## Give each salesperson their own demo login

Never share the owner login or the main demo account. Each salesperson gets
their own account and their own seeded demo clinic. Salespeople only ever
need the site URL and their own login — **they never run scripts or handle
keys; everything below is done by you (the owner) once per salesperson**:

1. Ask the salesperson to open https://clinic-desk-web.vercel.app →
   **Start free trial** and create an account with their own email and a
   password.
2. They sign in and create the clinic (any name; the reset script replaces it).
3. Seed a clean, full demo clinic into that account. First make sure the auth
   user exists (step 1), then in your own terminal:

   macOS / Linux (bash / zsh):

   ```bash
   cd path/to/clinic-desk
   SUPABASE_SECRET_KEY=sb_secret_... DEMO_EMAIL=salesperson@example.com node scripts/reset-demo.mjs --apply
   ```

   Windows (PowerShell):

   ```powershell
   cd path\to\clinic-desk
   $env:SUPABASE_SECRET_KEY = "sb_secret_..."
   $env:DEMO_EMAIL = "salesperson@example.com"
   node scripts/reset-demo.mjs --apply
   ```

   The secret key stays on your machine — never put it in this repo, a doc,
   email or chat. The script deletes every clinic owned by `DEMO_EMAIL` and
   recreates the "Asha Family Clinic" demo (6 patients, 5 appointments today,
   3 invoices, 3 visits, 5 reminders) on the Clinic plan. Patient and clinic
   emails are set to `DEMO_EMAIL`, so reminder emails sent during a demo land
   in the salesperson's own inbox. Run without `--apply` for a dry run.

After that, the salesperson just signs in and demos. Before a call they check
that Today shows the 5 appointments (if not, they pick the date with bookings
on Appointments). If the data looks stale they message you — "please reset
demo data" — and you rerun the command above. They never touch a terminal,
the secret key or any status URL.

## What to send a client

- **Landing page:** https://clinic-desk-web.vercel.app — send this link on
  WhatsApp/email. It has features, pricing, a "How to pay" section with bank
  details, FAQ, contact email and a free-trial button.
- **Brochure (PDF):** `docs/sales/ClinicDesk-Brochure.pdf` — 4-page
  client-facing brochure (pitch, platforms, features with real screenshots,
  pricing, how to pay, onboarding steps, FAQ, contact). Safe to forward on
  WhatsApp/email.
- **Walkthrough video (MP4):** `docs/sales/ClinicDesk-Demo-Walkthrough.mp4` —
  ~2.5-minute narrated tour of the real product (web + Android, with iPhone
  coming), pricing and how to buy. Safe to send to prospects.
- **Sales & demo guide (PDF):** `docs/sales/ClinicDesk-Sales-Playbook.pdf` —
  shareable: written for the sales team but safe to hand a clinic (features,
  demo flow, pricing, payment, honest answers, onboarding, contact).
- **Live walkthrough:** screen-share from the salesperson's own demo account
  (see `docs/DEMO-SCRIPT.md` and the sales & demo guide PDF).
- **After the call:** send the landing page again; when the clinic picks a
  plan, point them to the bank details on the page or in **Plan & billing**.
  The clinic transfers and submits the UTR in the app (or emails the
  screenshot / transaction ID to worktuneer@gmail.com); the owner verifies it
  and approves the clinic in `/admin` the same day, then sends the GST
  invoice/receipt. Do not hand out the demo login.
- **Their data:** the clinic adds patients and bookings in the app; offer a
  10-minute call to enter the first few. There is no CSV import yet.

The sales kit lives in `docs/sales/` — see `docs/sales/README.md` for what
each file is for and how to rebuild the PDFs/video from `docs/sales/src/`.
Both PDFs are written to be shareable; neither contains logins or secrets.

## Onboarding a paying clinic (handoff checklist)

1. **Account** — clinic owner signs up from the landing page (**Start free
   trial** → Create account). If email confirmation is switched on in
   Supabase, they confirm the email first.
2. **Plan & payment** — the clinic's 14-day free trial starts automatically.
   When they choose Solo / Clinic / Multi-clinic, they transfer to the bank
   details on the landing page / **Plan & billing** and submit the UTR in
   **Plan & billing → I've paid** (or email the screenshot / transaction ID
   to worktuneer@gmail.com). You verify the transfer, open `/admin` with
   worktuneer@gmail.com and approve the payment (plan + months) — the clinic
   activates immediately with an expiry date. Send the GST invoice/receipt and
   note the renewal date. Renewals extend from the current `paid_until`.
3. **Clinic profile** — Settings → clinic name, phone, **email** (reply-to
   used on reminder emails), address, GSTIN, invoice prefix, default tax %,
   reminder lead time (hours before appointment). These appear on printed
   invoices and prescriptions.
4. **Staff** — each staff member creates an account first; the owner then
   adds their email in Settings → Staff and picks Doctor or Receptionist.
   Owner can change roles, disable or remove staff at any time.
5. **First data** — add patients, book appointments, record a visit, raise an
   invoice and do one test print (invoices and prescriptions). Offer a
   10-minute call to enter the first few patients together.
6. **Android** — the app is configured with the Supabase project URL and
   publishable key at build time (`--dart-define`). Today all clinics on the
   shared ClinicDesk Supabase project use the same build; a clinic gets the
   app by installing the APK and signing in with its own account. An
   iPhone/iPad build from the same Flutter project is planned; it needs an
   Apple Developer account before it can be installed by clients.
7. **Go-live checklist**
   - Move the Supabase project to a paid plan (free plan pauses after ~a week of inactivity and has 500 MB DB).
   - Turn on email confirmation and configure Supabase Auth SMTP so signup and password-reset emails deliver reliably (separate from the app's reminder SMTP).
   - Confirm the reminder SMTP env vars in Vercel: `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `EMAIL_FROM` (Gmail App Password for worktuneer@gmail.com, stored only in Vercel env — never in chat, docs or the repo). Without them the Reminders page shows "Email not configured".
   - Confirm the clinic's staff emails are added to patient records that should receive reminders (patients without an email are skipped).
   - Decide the clinic's privacy/consent wording for patient data (e.g. under India's DPDP Act); ClinicDesk isolates data per clinic but is not a compliance certification.
   - Save the clinic's Supabase project ref, database password and secret key in a password manager — never in the repo or chat.

## Security rules for the team

- Never put the Supabase secret key, database password, Gmail App Password, a
  clinic owner's password or the PAN/address/phone numbers from the bank PDF
  in a doc, ticket, chat or the repo.
- The publishable key (`sb_publishable_...`) and project URL are public by
  design.
- Bank details that are public on purpose: account holder, bank, account
  number and IFSC only.
- The reset script is destructive — only run it against the demo project or a
  salesperson's dedicated demo account.
- Platform admins are the emails in `public.platform_admins` (seeded with
  worktuneer@gmail.com). Do not add salespeople or clients there — `/admin`
  can activate any clinic.
