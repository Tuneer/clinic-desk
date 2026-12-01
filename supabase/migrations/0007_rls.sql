-- 0007_rls.sql — row level security on every tenant table

alter table public.clinics            enable row level security;
alter table public.profiles           enable row level security;
alter table public.clinic_members     enable row level security;
alter table public.clinic_counters    enable row level security;
alter table public.patients           enable row level security;
alter table public.appointments       enable row level security;
alter table public.visits             enable row level security;
alter table public.prescription_items enable row level security;
alter table public.invoices           enable row level security;
alter table public.invoice_items      enable row level security;
alter table public.payments           enable row level security;
alter table public.reminders          enable row level security;

-- clinics: read if member; edit if owner; create ONLY via create_clinic()
create policy clinics_select on public.clinics for select to authenticated
  using (public.is_clinic_member(id));
create policy clinics_update on public.clinics for update to authenticated
  using (public.is_clinic_owner(id)) with check (public.is_clinic_owner(id));

-- profiles: self or co-members
create policy profiles_select on public.profiles for select to authenticated
  using (
    id = auth.uid()
    or exists (
      select 1 from clinic_members me
      join clinic_members them on them.clinic_id = me.clinic_id
      where me.user_id = auth.uid() and them.user_id = profiles.id
    )
  );
create policy profiles_update on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

-- clinic_members: see own row + colleagues; mutate only if owner
create policy members_select on public.clinic_members for select to authenticated
  using (user_id = auth.uid() or public.is_clinic_member(clinic_id));
create policy members_insert on public.clinic_members for insert to authenticated
  with check (public.is_clinic_owner(clinic_id));
create policy members_update on public.clinic_members for update to authenticated
  using (public.is_clinic_owner(clinic_id)) with check (public.is_clinic_owner(clinic_id));
create policy members_delete on public.clinic_members for delete to authenticated
  using (public.is_clinic_owner(clinic_id) and user_id <> auth.uid());

-- clinic_counters: no client policies — only SECURITY DEFINER functions touch it

create policy patients_select on public.patients for select to authenticated
  using (public.is_clinic_member(clinic_id));
create policy patients_insert on public.patients for insert to authenticated
  with check (public.is_clinic_member(clinic_id));
create policy patients_update on public.patients for update to authenticated
  using (public.is_clinic_member(clinic_id)) with check (public.is_clinic_member(clinic_id));

create policy appointments_select on public.appointments for select to authenticated
  using (public.is_clinic_member(clinic_id));
create policy appointments_insert on public.appointments for insert to authenticated
  with check (public.is_clinic_member(clinic_id));
create policy appointments_update on public.appointments for update to authenticated
  using (public.is_clinic_member(clinic_id)) with check (public.is_clinic_member(clinic_id));

create policy visits_select on public.visits for select to authenticated
  using (public.is_clinic_member(clinic_id));
create policy visits_insert on public.visits for insert to authenticated
  with check (public.is_clinic_member(clinic_id));
create policy visits_update on public.visits for update to authenticated
  using (public.is_clinic_member(clinic_id)) with check (public.is_clinic_member(clinic_id));

create policy rx_select on public.prescription_items for select to authenticated
  using (public.is_clinic_member(clinic_id));
create policy rx_insert on public.prescription_items for insert to authenticated
  with check (public.is_clinic_member(clinic_id));
create policy rx_update on public.prescription_items for update to authenticated
  using (public.is_clinic_member(clinic_id)) with check (public.is_clinic_member(clinic_id));
create policy rx_delete on public.prescription_items for delete to authenticated
  using (public.is_clinic_member(clinic_id));

create policy invoices_select on public.invoices for select to authenticated
  using (public.is_clinic_member(clinic_id));
create policy invoices_insert on public.invoices for insert to authenticated
  with check (public.is_clinic_member(clinic_id));
create policy invoices_update on public.invoices for update to authenticated
  using (public.is_clinic_member(clinic_id)) with check (public.is_clinic_member(clinic_id));

create policy invoice_items_select on public.invoice_items for select to authenticated
  using (public.is_clinic_member(clinic_id));
create policy invoice_items_insert on public.invoice_items for insert to authenticated
  with check (public.is_clinic_member(clinic_id));
create policy invoice_items_update on public.invoice_items for update to authenticated
  using (public.is_clinic_member(clinic_id)) with check (public.is_clinic_member(clinic_id));
create policy invoice_items_delete on public.invoice_items for delete to authenticated
  using (public.is_clinic_member(clinic_id));

create policy payments_select on public.payments for select to authenticated
  using (public.is_clinic_member(clinic_id));
create policy payments_insert on public.payments for insert to authenticated
  with check (public.is_clinic_member(clinic_id));

create policy reminders_select on public.reminders for select to authenticated
  using (public.is_clinic_member(clinic_id));
create policy reminders_insert on public.reminders for insert to authenticated
  with check (public.is_clinic_member(clinic_id));
create policy reminders_update on public.reminders for update to authenticated
  using (public.is_clinic_member(clinic_id)) with check (public.is_clinic_member(clinic_id));
