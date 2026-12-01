-- 0006_functions.sql

-- RLS helpers: SECURITY DEFINER so they bypass RLS and cannot recurse.
create or replace function public.is_clinic_member(p_clinic uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from clinic_members
    where clinic_id = p_clinic and user_id = auth.uid() and is_active
  );
$$;

create or replace function public.is_clinic_owner(p_clinic uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from clinic_members
    where clinic_id = p_clinic and user_id = auth.uid() and is_active and role = 'owner'
  );
$$;

-- Atomic onboarding: clinic + owner membership + counters
create or replace function public.create_clinic(p_name text)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  insert into clinics (name) values (p_name) returning id into v_id;
  insert into clinic_members (clinic_id, user_id, role) values (v_id, auth.uid(), 'owner');
  insert into clinic_counters (clinic_id, counter, next_value) values (v_id, 'invoice', 1);
  return v_id;
end $$;

-- Concurrency-safe per-clinic invoice numbering: INV-00001, INV-00002, ...
create or replace function public.next_invoice_no(p_clinic uuid)
returns text language plpgsql security definer set search_path = public as $$
declare v_prefix text; v_num int;
begin
  if not public.is_clinic_member(p_clinic) then
    raise exception 'not a member of clinic';
  end if;
  select invoice_prefix into v_prefix from clinics where id = p_clinic;
  insert into clinic_counters (clinic_id, counter, next_value)
  values (p_clinic, 'invoice', 1)
  on conflict (clinic_id, counter) do nothing;
  update clinic_counters set next_value = next_value + 1
   where clinic_id = p_clinic and counter = 'invoice'
   returning next_value - 1 into v_num;
  return v_prefix || '-' || lpad(v_num::text, 5, '0');
end $$;

-- Profile row on signup
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email, full_name)
  values (new.id, new.email, coalesce(new.raw_user_meta_data->>'full_name',''));
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;

create trigger patients_touch before update on public.patients
  for each row execute function public.touch_updated_at();
create trigger appointments_touch before update on public.appointments
  for each row execute function public.touch_updated_at();
