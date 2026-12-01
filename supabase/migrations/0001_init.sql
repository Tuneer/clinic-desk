-- 0001_init.sql — tenancy, profiles, patients

create extension if not exists pgcrypto;

create type member_role as enum ('owner','doctor','receptionist');
create type appointment_status as enum ('booked','confirmed','checked_in','completed','cancelled','no_show');
create type invoice_status as enum ('draft','unpaid','partial','paid','void');
create type invoice_item_kind as enum ('consultation','procedure','medicine','other');
create type payment_method as enum ('cash','upi','card','bank_transfer','other');
create type reminder_channel as enum ('whatsapp','sms');
create type reminder_status as enum ('pending','sent','failed','cancelled');

create table public.clinics (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  phone text,
  address text,
  gstin text,
  timezone text not null default 'Asia/Kolkata',
  invoice_prefix text not null default 'INV',
  default_tax_rate numeric(5,2) not null default 0 check (default_tax_rate >= 0 and default_tax_rate <= 100),
  reminder_hours_before int not null default 24 check (reminder_hours_before between 1 and 168),
  settings jsonb not null default '{}',
  created_at timestamptz not null default now()
);

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  full_name text not null default '',
  phone text,
  created_at timestamptz not null default now()
);

create table public.clinic_members (
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role member_role not null default 'receptionist',
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  primary key (clinic_id, user_id)
);

-- Per-clinic counters (invoice numbering)
create table public.clinic_counters (
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  counter text not null,
  next_value int not null default 1,
  primary key (clinic_id, counter)
);

create table public.patients (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  full_name text not null,
  phone text not null,
  gender text check (gender in ('male','female','other')),
  dob date,
  address text,
  notes text,
  archived_at timestamptz,
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index patients_clinic_phone_idx on public.patients (clinic_id, phone);
create index patients_clinic_name_idx on public.patients (clinic_id, lower(full_name));
