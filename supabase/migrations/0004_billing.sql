-- 0004_billing.sql

create table public.invoices (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  patient_id uuid not null references public.patients(id) on delete restrict,
  visit_id uuid references public.visits(id) on delete set null,
  invoice_no text not null,
  status invoice_status not null default 'unpaid',
  subtotal numeric(12,2) not null default 0,
  discount numeric(12,2) not null default 0,
  tax_rate numeric(5,2) not null default 0,
  tax_amount numeric(12,2) not null default 0,
  total numeric(12,2) not null default 0,
  amount_paid numeric(12,2) not null default 0,
  issued_at timestamptz not null default now(),
  created_by uuid references public.profiles(id),
  unique (clinic_id, invoice_no),
  unique (id, clinic_id)
);
create index invoices_clinic_status_idx on public.invoices (clinic_id, status, issued_at desc);
create index invoices_patient_idx on public.invoices (patient_id);

create table public.invoice_items (
  id uuid primary key default gen_random_uuid(),
  invoice_id uuid not null,
  clinic_id uuid not null,
  position int not null default 0,
  kind invoice_item_kind not null default 'consultation',
  description text not null,
  qty numeric(10,2) not null default 1 check (qty > 0),
  unit_price numeric(12,2) not null check (unit_price >= 0),
  line_total numeric(12,2) generated always as (qty * unit_price) stored,
  foreign key (invoice_id, clinic_id) references public.invoices (id, clinic_id) on delete cascade
);

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  invoice_id uuid not null,
  clinic_id uuid not null,
  amount numeric(12,2) not null check (amount > 0),
  method payment_method not null default 'cash',
  reference text,
  paid_at timestamptz not null default now(),
  recorded_by uuid references public.profiles(id),
  foreign key (invoice_id, clinic_id) references public.invoices (id, clinic_id) on delete cascade
);
create index payments_invoice_idx on public.payments (invoice_id);
create index payments_clinic_time_idx on public.payments (clinic_id, paid_at desc);
