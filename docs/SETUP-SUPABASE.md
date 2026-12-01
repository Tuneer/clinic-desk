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

The **secret key** (`sb_secret_…`, older name "service_role") must never appear in the web client or Flutter. It is server-only and we are not using it yet.

## 3. Wire the web app

```bash
cd /Users/pankaj/Desktop/Tuneer/clinic-desk/apps/web
cp .env.local.example .env.local
```

Fill in `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, then:

```bash
source ~/.nvm/nvm.sh && nvm use 22
npm run dev
```

Open http://localhost:3000 — you should get the ClinicDesk sign-in screen.

## 4. Auth settings (one-time)

Authentication → Sign In / Providers → **Email**: enabled.

- Decide **Confirm email**:
  - Development: turn it **off** so signup logs you in immediately.
  - Pilots/production: turn it **on**.
- URL Configuration:
  - Site URL: `http://localhost:3000` (replace with the real domain later)
  - Additional redirect URLs: `http://localhost:3000/auth/callback`
- SMTP: the built-in sender is heavily rate-limited. Before inviting real clinics, configure **Resend** (free 100 emails/day) under Authentication → SMTP.

## 5. Apply the migrations (choose one)

### Option A — CLI (recommended)

Run in the repo root. The `login` and `link` steps are interactive and must be run by you in your own terminal:

```bash
cd /Users/pankaj/Desktop/Tuneer/clinic-desk
npx supabase init                 # creates supabase/config.toml (answer "n" to VS Code settings)
npx supabase login                # opens the browser — authorize with gdkntuneer@gmail.com
npx supabase link --project-ref <ref>   # <ref> = the subdomain in your project URL; paste DB password at the prompt
npx supabase db push              # applies 0001 → 0008 in order
```

After linking, tell me and I can run `db push` and future migrations from my side without touching your password.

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
```

Do not re-run `0001` — it creates enum types and will error on the second run.

## 6. Verify (2 minutes)

1. Table editor shows **12 tables**: clinics, profiles, clinic_members, clinic_counters, patients, appointments, visits, prescription_items, invoices, invoice_items, payments, reminders. Storage shows the private bucket **clinic-docs**.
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
export PATH="$HOME/Desktop/flutter/bin:$PATH"
cd /Users/pankaj/Desktop/Tuneer/clinic-desk/apps/mobile
flutter devices          # pick your emulator or phone
flutter run \
  --dart-define=SUPABASE_URL=https://<ref>.supabase.co \
  --dart-define=SUPABASE_PUBLISHABLE_KEY=<publishable-key>
```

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

1. Seed a demo clinic and 20 patients (script to be added) so screens have realistic data.
2. Patients module (list, search, create, CSV import) on web + Flutter.
3. Two-account tenant-isolation test script.
