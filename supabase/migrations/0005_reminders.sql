-- 0005_reminders.sql

create table public.reminders (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  appointment_id uuid references public.appointments(id) on delete cascade,
  channel reminder_channel not null default 'whatsapp',
  recipient_phone text not null,
  template_key text not null default 'appointment_reminder',
  payload jsonb not null default '{}',
  scheduled_at timestamptz not null,
  status reminder_status not null default 'pending',
  attempts int not null default 0,
  provider_message_id text,
  last_error text,
  sent_at timestamptz,
  created_at timestamptz not null default now()
);
create index reminders_due_idx on public.reminders (scheduled_at) where status = 'pending';
create index reminders_appointment_idx on public.reminders (appointment_id);
