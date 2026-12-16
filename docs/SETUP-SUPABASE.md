# Supabase setup — ClinicDesk

Account for all online services: **gdkntuneer@gmail.com** (temporary account, per your instruction).

Everything below happens in the browser or your own terminal. **Never paste the database password or the secret key into chat.**

---

## 1. Create the project (~5 minutes)

1. Open https://supabase.com and sign up / sign in with **gdkntuneer@gmail.com** (confirm the email).
2. **New project**:
   - Organization: `Tuneer` (create it if prompted)
   - Name: `clinic-desk`
   - Region: **Mumbai (ap-south-1)** if listed, otherwise **Singapore**
   - Database password: generate a long random one and save it in a password manager (or macOS Keychain). You will need it once in step 5.
   - Plan: Free
3. Wait ~2 minutes for provisioning.

## 2. Copy the two public values

Project Settings → **API**:

| Value | Looks like | Where it goes |
|---|---|---|
| Project URL | `https://<ref>.supabase.co` | web `.env.local`, Flutter dart-define |
| Publishable key | starts with `sb_publishable_` (older projects: "anon public" JWT) | same |

The **secret key** (`sb_secret_…`, older name "service_role") must never appear in the web client or Flutter. It is server-only — the only script that takes it is `scripts/reset-demo.mjs` (demo seeding), run by the owner in their own terminal.

## 3. Wire the web app

```bash
cd clinic-desk/apps/web
cp .env.local.example .env.local
```

Windows PowerShell: `cd path\to\clinic-desk\apps\web` then `copy .env.local.example .env.local`.

Fill in `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`. To send appointment reminder emails from the web app, also fill in the server-only `SMTP_HOST` (`smtp.gmail.com`), `SMTP_PORT` (`465`), `SMTP_USER` (gdkntuneer@gmail.com), `SMTP_PASS` (a Google **App Password** — Google Account → Security → 2-Step Verification → App passwords — never the account password, never in chat/repo) and `EMAIL_FROM` (`ClinicDesk <gdkntuneer@gmail.com>`). Without them the Reminders page shows "Email not configured" and sending is disabled. Then:

```bash
npm install
npm run dev
```

(Node 20+ is enough; if you use nvm on macOS/Linux run `source ~/.nvm/nvm.sh && nvm use 22` first.)

Open http://localhost:3000 — you should get the ClinicDesk sign-in screen.

## 4. Auth settings (one-time)

Authentication → Sign In / Providers → **Email**: enabled.

- Decide **Confirm email**:
  - Development: turn it **off** so signup logs you in immediately.
  - Pilots/production: turn it **on**.
- URL Configuration:
  - Site URL: `http://localhost:3000` (replace with the real domain later)
  - Additional redirect URLs: `http://localhost:3000/auth/callback`
- SMTP: the built-in sender is heavily rate-limited. Before inviting real clinics, configure **Resend** (free 100 emails/day) under Authentication → SMTP. This Auth SMTP is separate from the app's reminder SMTP (section 3) — Auth sends confirmation and password-reset emails, the app sends appointment reminders.

## 5. Apply the migrations (choose one)

### Option A — CLI (recommended)

Run in the repo root. The `login` and `link` steps are interactive and must be run by you in your own terminal:

```bash
cd clinic-desk
npx supabase init                 # creates supabase/config.toml (answer "n" to VS Code settings)
npx supabase login                # opens the browser — authorize with gdkntuneer@gmail.com
npx supabase link --project-ref <ref>   # <ref> = the subdomain in your project URL; paste DB password at the prompt
npx supabase db push --remote     # applies 0001 → 0011 in order (--remote = hosted project; without it CLI 3.x targets a local Docker stack)
```

If the CLI prints `Cannot find project ref` or `Target: local stack (127.0.0.1:54322)`, run `npx supabase login` and `npx supabase link --project-ref <ref>` first (it asks for the database password; reset it from Project Settings → Database if you don't have it), then run `npx supabase db push --remote` again. Or use Option B below — no CLI or password needed.

(On Windows use `cd path\to\clinic-desk`; the `npx` commands are identical.)

After the one-time `login` and `link`, `npx supabase db push --remote` can be run again whenever a new migration is added — run it in your own terminal.

### Option B — SQL editor (no CLI)

Dashboard → SQL Editor → paste each file **in order** and run:

```
supabase/migrations/0001_init.sql
0002_appointments.sql
0003_clinical.sql
0004_billing.sql
0005_reminders.sql
0006_functions.sql
0007_rls.sql
0008_storage.sql
0009_staff.sql
0010_security.sql
0011_email_reminders_plans.sql
```

Do not re-run `0001` — it creates enum types and will error on the second run.
`0011` adds the `email` reminder channel, plans/trial access checks
(`clinic_has_access`, `clinic_staff_limit`), `plan_payments`,
`platform_admins` (seeded with gdkntuneer@gmail.com), the staff RPCs and the
admin console RPCs used by `/admin` and `/plan` on the web app.

## 6. Verify (2 minutes)

1. Table editor shows **14 tables**: clinics, profiles, clinic_members, clinic_counters, patients, appointments, visits, prescription_items, invoices, invoice_items, payments, reminders, plan_payments, platform_admins. Storage shows the private bucket **clinic-docs**. `platform_admins` should contain `gdkntuneer@gmail.com`.
2. Sign up from the web app → a row appears in `profiles` automatically (trigger).
3. Create a clinic on the dashboard → rows appear in `clinics`, `clinic_members`, `clinic_counters`.
4. Confirm RLS everywhere — run in SQL editor:

```sql
select relname, relrowsecurity
from pg_class
where relnamespace = 'public'::regnamespace and relkind = 'r'
order by 1;
```

Every row must show `true`. `clinic_counters` intentionally has no policies (functions only).

## 7. Run the Flutter app

```bash
# Make sure `flutter` is on PATH (on macOS here it lives in ~/Desktop/flutter/bin)
cd clinic-desk/apps/mobile
flutter pub get
flutter devices          # pick your emulator or phone
flutter run \
  --dart-define=SUPABASE_URL=https://<ref>.supabase.co \
  --dart-define=SUPABASE_PUBLISHABLE_KEY=<publishable-key>
```

On Windows this is the same: install Flutter (e.g. `C:\src\flutter`), add
`C:\src\flutter\bin` to PATH, then run the same commands from PowerShell. The
Mac-generated files under `android/local.properties` and `ios/Flutter/` are
gitignored and recreated for the local SDK automatically.

Without the defines the app shows a setup screen instead of crashing.

## 8. What to send back

- Project ref (`<ref>`) and the **publishable** key — or just put them in `apps/web/.env.local` yourself and say "done".
- Never send: DB password, secret key, 2FA codes.

## 9. Security and cost notes

- The publishable key is public by design — RLS policies protect the data.
- The secret key bypasses RLS. Server-only. Never in Flutter, never committed, never in chat.
- `.env` files are gitignored in this repo.
- Enable 2FA on the Supabase account and keep recovery details current, since this is a temporary Gmail.
- Free tier: 500 MB database, 1 GB storage, project pauses after ~1 week of inactivity — fine while building; move to Pro (~$25/mo) when the first clinic pays.
- Everything that touches patient data stays in `ap-south-1` (Mumbai) or Singapore if Mumbai is unavailable — note the choice in your privacy page.

## 10. Next steps once connected

1. Seed the demo clinic: `node scripts/reset-demo.mjs` (dry run) then `--apply` with `SUPABASE_SECRET_KEY` set — seeds the "Asha Family Clinic" demo (6 patients, 5 appointments today, 3 invoices, 3 visits, 5 reminders) on the Clinic plan, with patient/clinic emails set to `DEMO_EMAIL` so reminder emails land in a real inbox.
2. Sign in on the web app with **gdkntuneer@gmail.com** and open **/admin** — that is where you verify a clinic's bank transfer (UTR / transaction ID) and activate or renew it. New clinics get a 14-day free trial with 2 staff seats; `/plan` shows the current plan, bank details and the "I've paid" form.
3. Two-account tenant-isolation test script.
4. See `docs/SALES-KIT.md` for pricing, per-salesperson demo logins and the client onboarding checklist.
