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
│   └── migrations/ 0001–0008 (run in order)
├── docs/
│   └── SETUP-SUPABASE.md   ← start here
└── README.md
```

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
