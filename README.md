# ClinicDesk

Front-desk SaaS for small clinics: appointments, patient registry, visit notes + prescription PDFs, GST-ready billing, WhatsApp reminders, and a dashboard the owner opens daily.

- **Web dashboard** (`apps/web`): Next.js 15 + TypeScript + Tailwind v4 + Supabase SSR
- **Mobile app** (`apps/mobile`): Flutter (Material 3, Android first) + supabase_flutter
- **Backend** (`supabase/migrations`): Postgres schema, RLS, storage policies, numbering functions — designed for a hosted Supabase project
- **Business case**: `../docs/Vertical-SaaS-Playbook-2026.pdf` (in Tuneer/docs)

## Layout

```
clinic-desk/
├── apps/
│   ├── web/        Next.js web dashboard
│   └── mobile/     Flutter app
├── supabase/
│   └── migrations/ 0001–0009 (run in order)
├── docs/
│   ├── SETUP-SUPABASE.md   ← start here
│   └── DEMO-SCRIPT.md      ← sales walkthrough
└── README.md
```

## Features

- **Patients** — registry, search, patient detail with appointments, visits,
  invoices and profile tabs
- **Appointments** — day queue, confirm / check in / complete / cancel, overlap
  guard, booking automatically queues a reminder
- **Visits & prescriptions** — clinical notes, diagnosis, follow-up date,
  medicine table, printable visit summary
- **Billing** — invoices with line items and tax, part payments, dues,
  printable GSTIN invoice
- **Reminders** — outbox for appointment reminders (demo mode simulates
  sending; cancelling an appointment cancels its pending reminder)
- **Reports** — collections today / this month by payment mode, outstanding
  dues, recent payments
- **Settings & staff** — clinic profile, invoice prefix, default tax rate,
  reminder lead time, owner-managed staff invites by email (migration 0009)

## Prerequisites

```bash
# Flutter SDK lives at ~/Desktop/flutter (not on PATH)
export PATH="$HOME/Desktop/flutter/bin:$PATH"
flutter doctor

node -v   # 20+
```

## Quick start

1. Create the hosted Supabase project (see `docs/SETUP-SUPABASE.md`) with **gdkntuneer@gmail.com**.
2. Put the project URL and publishable key into `apps/web/.env.local` (copy `.env.local.example`).
3. Apply migrations: `npx supabase login` → `npx supabase link --project-ref <ref>` → `npx supabase db push`.
4. Web: `cd apps/web && npm install && npm run dev` → http://localhost:3000
5. Mobile: `cd apps/mobile && flutter run --dart-define=SUPABASE_URL=... --dart-define=SUPABASE_PUBLISHABLE_KEY=...`

## Conventions

- Every table carries `clinic_id`; composite FKs prevent cross-tenant rows.
- RLS on everything; helpers `is_clinic_member` / `is_clinic_owner` are `SECURITY DEFINER`.
- Money: `numeric` in Postgres, integer paise in app math.
- Timestamps: `timestamptz`; day boundaries in the clinic's timezone.
- Service-role key is server-only (never in Flutter, never in `NEXT_PUBLIC_*`).

## Demo data

The sales demo runs on one seeded clinic ("Asha Family Clinic"). To restore it
after a messy demo:

```bash
# dry run — prints what would change
node scripts/reset-demo.mjs

# wipe and reseed (needs the secret key; never commit it)
SUPABASE_SECRET_KEY=sb_secret_... node scripts/reset-demo.mjs --apply
```

The secret key lives in the Supabase dashboard under Project Settings → API
keys. The script deletes every clinic owned by the demo user, so only use it
against the demo project.

## Deployment

The web app deploys to Vercel with the repo's `apps/web` directory as the
project root. Production environment variables:

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`

For password reset emails to return to the app, add these to Supabase Auth →
URL Configuration → Redirect URLs:

- `https://clinic-desk-web.vercel.app/reset-password`
- `http://localhost:3000/reset-password` (local development)

Sign-in works on the deployed domain without extra configuration; add the
domain to Supabase Auth → URL Configuration if email confirmation links should
return to production.

## Keep-alive

Free-plan Supabase projects pause after about a week without activity. The
deployed app exposes `GET /api/keepalive`, which performs a lightweight
PostgREST read, and `apps/web/vercel.json` runs it daily via a Vercel cron
(03:17 UTC). A 200 JSON response means the demo backend is awake:

```bash
curl -s https://clinic-desk-web.vercel.app/api/keepalive
```

If the project was already paused, restore it from the Supabase dashboard
first — while paused the project hostname does not resolve.
