-- 0010_security.sql — tenant-safe FKs, column-level grants, anon lockdown

-- 1. Composite tenant FKs -----------------------------------------------------
-- Ensure a row can never reference a patient / appointment / visit that
-- belongs to a different clinic.
alter table public.patients
  add constraint patients_id_clinic_key unique (id, clinic_id);
alter table public.appointments
  add constraint appointments_id_clinic_key unique (id, clinic_id);

alter table public.appointments
  add constraint appointments_patient_clinic_fkey
  foreign key (patient_id, clinic_id) references public.patients (id, clinic_id)
  on delete restrict;

alter table public.visits
  add constraint visits_patient_clinic_fkey
  foreign key (patient_id, clinic_id) references public.patients (id, clinic_id)
  on delete restrict;

alter table public.visits
  add constraint visits_appointment_clinic_fkey
  foreign key (appointment_id, clinic_id) references public.appointments (id, clinic_id)
  on delete no action;

alter table public.invoices
  add constraint invoices_patient_clinic_fkey
  foreign key (patient_id, clinic_id) references public.patients (id, clinic_id)
  on delete restrict;

alter table public.invoices
  add constraint invoices_visit_clinic_fkey
  foreign key (visit_id, clinic_id) references public.visits (id, clinic_id)
  on delete no action;

alter table public.reminders
  add constraint reminders_appointment_clinic_fkey
  foreign key (appointment_id, clinic_id) references public.appointments (id, clinic_id)
  on delete no action;

-- 2. Lock down anon -----------------------------------------------------------
revoke all on all tables in schema public from anon;

-- 3. Column-level grants -------------------------------------------------------
-- Profiles: users may only edit their own display name and phone.
revoke insert, update, delete on public.profiles from authenticated;
grant update (full_name, phone) on public.profiles to authenticated;

-- Clinics: owners may edit settings fields but not id or created_at.
revoke insert, update, delete on public.clinics from authenticated;
grant update (
  name, phone, address, gstin, timezone, invoice_prefix,
  default_tax_rate, reminder_hours_before, settings
) on public.clinics to authenticated;

-- 4. Function hardening --------------------------------------------------------
create or replace function public.create_clinic(p_name text)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_id uuid; v_name text;
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  v_name := btrim(coalesce(p_name, ''));
  if char_length(v_name) < 2 or char_length(v_name) > 120 then
    raise exception 'invalid clinic name';
  end if;
  insert into clinics (name) values (v_name) returning id into v_id;
  insert into clinic_members (clinic_id, user_id, role) values (v_id, auth.uid(), 'owner');
  insert into clinic_counters (clinic_id, counter, next_value) values (v_id, 'invoice', 1);
  return v_id;
end $$;

revoke all on function public.is_clinic_member(uuid) from public, anon;
revoke all on function public.is_clinic_owner(uuid) from public, anon;
revoke all on function public.create_clinic(text) from public, anon;
revoke all on function public.next_invoice_no(uuid) from public, anon;
revoke all on function public.handle_new_user() from public, anon, authenticated;
revoke all on function public.touch_updated_at() from public, anon, authenticated;

grant execute on function public.is_clinic_member(uuid) to authenticated;
grant execute on function public.is_clinic_owner(uuid) to authenticated;
grant execute on function public.create_clinic(text) to authenticated;
grant execute on function public.next_invoice_no(uuid) to authenticated;
