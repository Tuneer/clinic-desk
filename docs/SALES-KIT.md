# ClinicDesk — Sales & Client Onboarding Kit

For salespeople and for onboarding a paying clinic. The live product is at
https://clinic-desk-web.vercel.app — the root URL is now a public landing page
(features, pricing, FAQ, free-trial signup) that can be shared with clients
without sharing any login.

## What you are selling

**One-liner:** ClinicDesk is the front desk for a small clinic — patients,
appointments, visit notes with printable prescriptions, GST-ready billing with
dues, reminders and daily collection reports. Web dashboard + Android app.

**Best fit:** single-doctor to 5-staff clinics, physiotherapy/dental/general
OPD, any clinic that runs on a paper appointment diary + billing book.

**Live today (safe to demo):**

- Patient registry with search and full history (appointments, visits, invoices, profile notes)
- Day queue: book, confirm, check in, complete, cancel; overlapping slots blocked
- Visit notes + medicine prescription with printable letterhead summary
- Invoices with line items, tax, part payments, dues, printable GSTIN invoice
- Reminder queue: auto-created on booking, cancelled on cancellation, outbox with send now / send due
- Reports: collections today/this month by payment mode, billed, outstanding, recent payments
- Settings + staff: clinic profile, invoice prefix, default tax, reminder lead time, owner-managed staff roles
- Roles: Owner, Doctor, Receptionist — data isolated per clinic by row-level security
- Android app: sign in, patients, appointments (queue + booking + reminder), billing (invoices, record payment)

**Demo-mode / not live yet (be honest — do not over-promise):**

- WhatsApp/SMS sending is **simulated** in the outbox. The queue, message text and schedule are real; a provider (WhatsApp Business / SMS) still has to be connected.
- Visit notes, reports and printing are on the web app; Android covers patients, appointments and billing.
- No online payment collection, no iOS app, no Play Store listing yet.
- No data import from other software yet (manual entry).
- No lab, inventory, insurance claims or multi-branch switching (multi-clinic plans are handled manually).

## Pricing (suggested — edit to taste)

The landing page shows these plans; edit the `PLANS` array in
`apps/web/src/app/page.tsx` if you change them.

| Plan | Suggested price | For |
| --- | --- | --- |
| Solo | ₹599 / clinic / month | Single-doctor clinic, 1 doctor + 1 front desk |
| Clinic | ₹1,199 / clinic / month | Growing clinic, up to 5 staff accounts |
| Multi-clinic | Custom | Multiple branches, onboarding + training |

- Suggested trial: 14 days free, no card.
- Suggested annual option: 2 months free on yearly prepay.
- Until there is a billing portal, collect the subscription by UPI / bank transfer and send a receipt manually.
- Prices on the page exclude applicable taxes (add GST on top as applicable).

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
   3 invoices, 3 visits, 5 reminders). Run without `--apply` for a dry run.

After that, the salesperson just signs in and demos. Before a call they check
that Today shows the 5 appointments (if not, they pick the date with bookings
on Appointments). If the data looks stale they message you — "please reset
demo data" — and you rerun the command above. They never touch a terminal,
the secret key or any status URL.

## What to send a client

- **Landing page:** https://clinic-desk-web.vercel.app — send this link on
  WhatsApp/email. It has features, pricing, FAQ and a free-trial button.
- **Brochure (PDF):** `docs/sales/ClinicDesk-Brochure.pdf` — 4-page
  client-facing brochure (pitch, features with real screenshots, pricing, FAQ,
  next steps). Safe to forward on WhatsApp/email.
- **Walkthrough video (MP4):** `docs/sales/ClinicDesk-Demo-Walkthrough.mp4` —
  ~2-minute narrated tour of the real product. Safe to send to prospects.
- **Live walkthrough:** screen-share from the salesperson's own demo account
  (see `docs/DEMO-SCRIPT.md` and the internal `docs/sales/ClinicDesk-Sales-Playbook.pdf`).
- **After the call:** send the landing page again and let the clinic owner
  create their own account. Do not hand out the demo login.

The sales kit lives in `docs/sales/` — see `docs/sales/README.md` for what
each file is for and how to rebuild the PDFs/video from `docs/sales/src/`.
The sales playbook PDF is **internal** — never send it to a client.

## Onboarding a paying clinic (handoff checklist)

1. **Account** — clinic owner signs up from the landing page (**Start free
   trial** → Create account). If email confirmation is switched on in
   Supabase, they confirm the email first.
2. **Clinic profile** — Settings → clinic name, phone, address, GSTIN,
   invoice prefix, default tax %, reminder lead time (hours before
   appointment). These appear on printed invoices and prescriptions.
3. **Staff** — each staff member creates an account first; the owner then
   adds their email in Settings → Staff and picks Doctor or Receptionist.
   Owner can change roles, disable or remove staff at any time.
4. **First data** — add patients, book appointments, record a visit, raise an
   invoice and do one test print (invoices and prescriptions).
5. **Android** — the app is configured with the Supabase project URL and
   publishable key at build time (`--dart-define`). Today all clinics on the
   shared ClinicDesk Supabase project use the same build; a clinic gets the
   app by installing the APK and signing in with its own account.
6. **Go-live checklist**
   - Move the Supabase project to a paid plan (free plan pauses after ~a week of inactivity and has 500 MB DB).
   - Turn on email confirmation and configure SMTP (e.g. Resend) so signup and password-reset emails deliver reliably.
   - Connect a real WhatsApp/SMS provider to the reminder queue (not built yet — development task).
   - Decide the clinic's privacy/consent wording for patient data (e.g. under India's DPDP Act); ClinicDesk isolates data per clinic but is not a compliance certification.
   - Save the clinic's Supabase project ref, database password and secret key in a password manager — never in the repo or chat.

## Security rules for the team

- Never put the Supabase secret key, database password or a clinic owner's
  password in a doc, ticket, chat or the repo.
- The publishable key (`sb_publishable_...`) and project URL are public by
  design.
- The reset script is destructive — only run it against the demo project or a
  salesperson's dedicated demo account.
