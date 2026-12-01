-- 0003_clinical.sql

create table public.visits (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  patient_id uuid not null references public.patients(id) on delete restrict,
  appointment_id uuid unique references public.appointments(id) on delete set null,
  doctor_id uuid not null references public.profiles(id),
  visited_at timestamptz not null default now(),
  chief_complaint text,
  examination text,
  diagnosis text,
  advice text,
  follow_up_date date,
  prescription_pdf_path text,
  created_at timestamptz not null default now(),
  unique (id, clinic_id)
);
create index visits_clinic_time_idx on public.visits (clinic_id, visited_at desc);
create index visits_patient_idx on public.visits (patient_id, visited_at desc);

-- clinic_id is denormalized on purpose: simpler/faster RLS, and the
-- composite FK makes tenant drift impossible.
create table public.prescription_items (
  id uuid primary key default gen_random_uuid(),
  visit_id uuid not null,
  clinic_id uuid not null,
  position int not null default 0,
  drug_name text not null,
  dosage text,
  frequency text,
  duration_days int check (duration_days between 1 and 365),
  instructions text,
  foreign key (visit_id, clinic_id) references public.visits (id, clinic_id) on delete cascade
);
create index prescription_items_visit_idx on public.prescription_items (visit_id, position);
