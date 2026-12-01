-- 0002_appointments.sql

create table public.appointments (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  patient_id uuid not null references public.patients(id) on delete restrict,
  doctor_id uuid references public.profiles(id),
  scheduled_at timestamptz not null,
  duration_minutes int not null default 15 check (duration_minutes between 5 and 240),
  status appointment_status not null default 'booked',
  reason text,
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index appointments_clinic_time_idx on public.appointments (clinic_id, scheduled_at);
create index appointments_patient_idx on public.appointments (patient_id);

-- Guard against double-booking the same doctor at the same instant.
-- Overlap beyond identical timestamps is checked in the booking server action.
create unique index appointments_no_dup_slot
  on public.appointments (doctor_id, scheduled_at)
  where status in ('booked','confirmed','checked_in');
