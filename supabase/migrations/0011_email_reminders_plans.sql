-- 0011_email_reminders_plans.sql
-- Email reminders (patient email instead of WhatsApp/SMS) and clinic plans:
-- 14-day trial, paid plans by bank transfer, platform-admin activation console.

-- 1. Email reminders -----------------------------------------------------------
alter type public.reminder_channel add value if not exists 'email';

alter table public.patients add column if not exists email text;

alter table public.reminders add column if not exists recipient_email text;
alter table public.reminders alter column recipient_phone drop not null;

-- Clinic contact email (shown as Reply-To on reminder emails).
alter table public.clinics add column if not exists email text;
grant update (email) on public.clinics to authenticated;

-- 2. Plans & trials -----------------------------------------------------------
-- The plan/status/date columns below are deliberately NOT granted for update to
-- authenticated: only platform admins change them, through the RPCs at the end.
alter table public.clinics
  add column if not exists plan text not null default 'trial'
    check (plan in ('trial', 'solo', 'clinic', 'multi')),
  add column if not exists plan_status text not null default 'trialing'
    check (plan_status in ('trialing', 'active', 'expired', 'cancelled')),
  add column if not exists trial_ends_at timestamptz,
  add column if not exists paid_until timestamptz,
  add column if not exists activated_at timestamptz,
  add column if not exists activated_by uuid;

-- Clinics that already exist keep working: comp them as an active Clinic plan.
update public.clinics
   set plan = 'clinic',
       plan_status = 'active',
       paid_until = now() + interval '10 years',
       activated_at = now(),
       trial_ends_at = coalesce(trial_ends_at, created_at + interval '14 days')
 where activated_at is null
   and plan = 'trial'
   and plan_status = 'trialing'
   and paid_until is null;

create or replace function public.clinic_has_access(p_clinic uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.clinics c
     where c.id = p_clinic
       and (
         (c.plan_status = 'trialing'
            and coalesce(c.trial_ends_at, c.created_at + interval '14 days') > now())
         or (c.plan_status = 'active' and c.paid_until is not null and c.paid_until > now())
       )
  );
$$;

-- Staff seat cap per plan: trial/solo 2 (doctor + front desk), clinic 5, multi unlimited.
create or replace function public.clinic_staff_limit(p_plan text)
returns int language sql immutable as $$
  select case p_plan
    when 'clinic' then 5
    when 'multi' then null
    else 2
  end;
$$;

create table if not exists public.platform_admins (
  email text primary key,
  created_at timestamptz not null default now()
);
alter table public.platform_admins enable row level security;
revoke all on table public.platform_admins from anon, authenticated;

-- The ClinicDesk operator. Add more admins with:
--   insert into public.platform_admins (email) values (lower('someone@example.com'));
insert into public.platform_admins (email)
values (lower('gdkntuneer@gmail.com'))
on conflict (email) do nothing;

create or replace function public.is_platform_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.platform_admins a
     where lower(a.email) = lower(coalesce(auth.jwt() ->> 'email', ''))
  );
$$;

create table if not exists public.plan_payments (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  plan text not null check (plan in ('solo', 'clinic', 'multi')),
  amount numeric(12, 2) not null default 0 check (amount >= 0),
  reference text not null,
  note text,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  months int check (months between 1 and 120),
  period_start timestamptz,
  period_end timestamptz,
  submitted_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  reviewed_by uuid,
  reviewed_at timestamptz
);
create index if not exists plan_payments_clinic_idx
  on public.plan_payments (clinic_id, created_at desc);

alter table public.plan_payments enable row level security;
revoke all on table public.plan_payments from anon, authenticated;
grant select, insert on table public.plan_payments to authenticated;

create policy plan_payments_select on public.plan_payments for select to authenticated
  using (public.is_clinic_member(clinic_id) or public.is_platform_admin());
create policy plan_payments_insert on public.plan_payments for insert to authenticated
  with check (
    public.is_clinic_owner(clinic_id)
    and submitted_by = auth.uid()
    and status = 'pending'
    and (months is null or months between 1 and 12)
    and period_start is null
    and period_end is null
    and reviewed_by is null
    and reviewed_at is null
  );

-- 3. Clinic lifecycle functions -------------------------------------------------

create or replace function public.create_clinic(p_name text)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_id uuid; v_name text;
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  v_name := btrim(coalesce(p_name, ''));
  if char_length(v_name) < 2 or char_length(v_name) > 120 then
    raise exception 'invalid clinic name';
  end if;
  insert into clinics (name, plan, plan_status, trial_ends_at)
  values (v_name, 'trial', 'trialing', now() + interval '14 days')
  returning id into v_id;
  insert into clinic_members (clinic_id, user_id, role) values (v_id, auth.uid(), 'owner');
  insert into clinic_counters (clinic_id, counter, next_value) values (v_id, 'invoice', 1);
  return v_id;
end $$;

create or replace function public.next_invoice_no(p_clinic uuid)
returns text language plpgsql security definer set search_path = public as $$
declare v_prefix text; v_num int;
begin
  if not public.is_clinic_member(p_clinic) then
    raise exception 'not a member of clinic';
  end if;
  if not public.clinic_has_access(p_clinic) then
    raise exception 'subscription inactive';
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

create or replace function public.add_clinic_member_by_email(
  p_clinic uuid,
  p_email text,
  p_role member_role
) returns json
language plpgsql security definer set search_path = public as $$
declare
  v_user uuid;
  v_name text;
  v_plan text;
  v_limit int;
  v_active int;
begin
  if not public.is_clinic_owner(p_clinic) then
    return json_build_object('status', 'forbidden');
  end if;
  if p_role not in ('doctor', 'receptionist') then
    return json_build_object('status', 'invalid_role');
  end if;
  if not public.clinic_has_access(p_clinic) then
    return json_build_object('status', 'subscription_inactive');
  end if;

  select plan into v_plan from clinics where id = p_clinic;
  v_limit := public.clinic_staff_limit(v_plan);
  select count(*) into v_active
    from clinic_members where clinic_id = p_clinic and is_active;
  if v_limit is not null and v_active >= v_limit then
    return json_build_object('status', 'plan_limit', 'limit', v_limit, 'plan', v_plan);
  end if;

  select id, full_name into v_user, v_name
    from profiles
   where lower(email) = lower(trim(p_email))
   limit 1;
  if v_user is null then
    return json_build_object('status', 'not_found');
  end if;

  if exists (
    select 1 from clinic_members
    where clinic_id = p_clinic and user_id = v_user and is_active
  ) then
    return json_build_object('status', 'already_member');
  end if;

  insert into clinic_members (clinic_id, user_id, role, is_active)
  values (p_clinic, v_user, p_role, true)
  on conflict (clinic_id, user_id)
  do update set role = excluded.role, is_active = true;

  return json_build_object('status', 'ok', 'full_name', coalesce(v_name, ''));
end $$;

-- Staff writes go through these SECURITY DEFINER RPCs so plan seat caps cannot
-- be bypassed with a direct table call.
create or replace function public.clinic_set_member_role(
  p_clinic uuid, p_user uuid, p_role member_role
) returns json
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_clinic_owner(p_clinic) then
    return json_build_object('status', 'forbidden');
  end if;
  if p_role not in ('doctor', 'receptionist') then
    return json_build_object('status', 'invalid_role');
  end if;
  if p_user = auth.uid() then
    return json_build_object('status', 'self');
  end if;
  if not public.clinic_has_access(p_clinic) then
    return json_build_object('status', 'subscription_inactive');
  end if;
  update clinic_members set role = p_role
   where clinic_id = p_clinic and user_id = p_user and role <> 'owner';
  if not found then
    return json_build_object('status', 'not_found');
  end if;
  return json_build_object('status', 'ok');
end $$;

create or replace function public.clinic_set_member_active(
  p_clinic uuid, p_user uuid, p_active boolean
) returns json
language plpgsql security definer set search_path = public as $$
declare v_plan text; v_limit int; v_active int;
begin
  if not public.is_clinic_owner(p_clinic) then
    return json_build_object('status', 'forbidden');
  end if;
  if p_user = auth.uid() then
    return json_build_object('status', 'self');
  end if;
  if not exists (
    select 1 from clinic_members
    where clinic_id = p_clinic and user_id = p_user and role <> 'owner'
  ) then
    return json_build_object('status', 'not_found');
  end if;
  if p_active then
    if not public.clinic_has_access(p_clinic) then
      return json_build_object('status', 'subscription_inactive');
    end if;
    select plan into v_plan from clinics where id = p_clinic;
    v_limit := public.clinic_staff_limit(v_plan);
    select count(*) into v_active
      from clinic_members where clinic_id = p_clinic and is_active;
    if v_limit is not null and v_active >= v_limit then
      return json_build_object('status', 'plan_limit', 'limit', v_limit, 'plan', v_plan);
    end if;
  end if;
  update clinic_members set is_active = p_active
   where clinic_id = p_clinic and user_id = p_user and role <> 'owner';
  return json_build_object('status', 'ok');
end $$;

create or replace function public.clinic_remove_member(
  p_clinic uuid, p_user uuid
) returns json
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_clinic_owner(p_clinic) then
    return json_build_object('status', 'forbidden');
  end if;
  if p_user = auth.uid() then
    return json_build_object('status', 'self');
  end if;
  delete from clinic_members
   where clinic_id = p_clinic and user_id = p_user and role <> 'owner';
  if not found then
    return json_build_object('status', 'not_found');
  end if;
  return json_build_object('status', 'ok');
end $$;

-- 4. Platform admin console RPCs ------------------------------------------------

create or replace function public.admin_list_clinics()
returns table (
  id uuid, name text, created_at timestamptz,
  plan text, plan_status text, trial_ends_at timestamptz, paid_until timestamptz,
  activated_at timestamptz, owner_email text, owner_name text,
  staff_count int, has_access boolean
)
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_platform_admin() then
    raise exception 'forbidden';
  end if;
  return query
    select c.id, c.name, c.created_at,
           c.plan, c.plan_status, c.trial_ends_at, c.paid_until, c.activated_at,
           (select p.email from public.clinic_members m
              join public.profiles p on p.id = m.user_id
             where m.clinic_id = c.id and m.role = 'owner'
             order by m.created_at limit 1),
           (select p.full_name from public.clinic_members m
              join public.profiles p on p.id = m.user_id
             where m.clinic_id = c.id and m.role = 'owner'
             order by m.created_at limit 1),
           (select count(*)::int from public.clinic_members m
             where m.clinic_id = c.id and m.is_active),
           public.clinic_has_access(c.id)
      from public.clinics c
     order by c.created_at desc;
end $$;

create or replace function public.admin_list_payments()
returns table (
  id uuid, clinic_id uuid, clinic_name text, plan text, amount numeric,
  reference text, note text, status text, months int,
  period_start timestamptz, period_end timestamptz, created_at timestamptz,
  submitted_email text
)
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_platform_admin() then
    raise exception 'forbidden';
  end if;
  return query
    select pp.id, pp.clinic_id, c.name, pp.plan, pp.amount, pp.reference, pp.note, pp.status,
           pp.months, pp.period_start, pp.period_end, pp.created_at,
           (select p.email from public.profiles p where p.id = pp.submitted_by)
      from public.plan_payments pp
      join public.clinics c on c.id = pp.clinic_id
     order by (pp.status = 'pending') desc, pp.created_at desc
     limit 200;
end $$;

create or replace function public.admin_activate_clinic(
  p_clinic uuid,
  p_plan text,
  p_months int,
  p_amount numeric default 0,
  p_reference text default null,
  p_payment uuid default null
) returns json
language plpgsql security definer set search_path = public as $$
declare v_base timestamptz; v_end timestamptz;
begin
  if not public.is_platform_admin() then
    raise exception 'forbidden';
  end if;
  if p_plan not in ('solo', 'clinic', 'multi') then
    raise exception 'invalid plan';
  end if;
  if p_months is null or p_months < 1 or p_months > 120 then
    raise exception 'invalid months';
  end if;
  if not exists (select 1 from public.clinics where id = p_clinic) then
    raise exception 'clinic not found';
  end if;

  select greatest(now(), coalesce(paid_until, now())) into v_base
    from public.clinics where id = p_clinic;
  v_end := v_base + make_interval(months => p_months);

  update public.clinics
     set plan = p_plan,
         plan_status = 'active',
         paid_until = v_end,
         activated_at = now(),
         activated_by = auth.uid()
   where id = p_clinic;

  if p_payment is not null then
    update public.plan_payments
       set status = 'approved',
           plan = p_plan,
           months = p_months,
           amount = case when p_amount is not null and p_amount > 0 then p_amount else amount end,
           reference = coalesce(nullif(btrim(coalesce(p_reference, '')), ''), reference),
           period_start = v_base,
           period_end = v_end,
           reviewed_by = auth.uid(),
           reviewed_at = now()
     where id = p_payment and clinic_id = p_clinic and status = 'pending';
    if not found then
      raise exception 'payment request not found or already reviewed';
    end if;
  else
    insert into public.plan_payments (
      clinic_id, plan, amount, reference, note, status, months,
      period_start, period_end, submitted_by, reviewed_by, reviewed_at
    ) values (
      p_clinic, p_plan, coalesce(p_amount, 0),
      coalesce(nullif(btrim(coalesce(p_reference, '')), ''), 'manual activation'),
      'Activated from admin console', 'approved', p_months,
      v_base, v_end, auth.uid(), auth.uid(), now()
    );
  end if;

  return json_build_object('status', 'ok', 'plan', p_plan, 'paid_until', v_end);
end $$;

create or replace function public.admin_reject_payment(p_payment uuid)
returns json
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_platform_admin() then
    raise exception 'forbidden';
  end if;
  update public.plan_payments
     set status = 'rejected', reviewed_by = auth.uid(), reviewed_at = now()
   where id = p_payment and status = 'pending';
  if not found then
    raise exception 'payment request not found or already reviewed';
  end if;
  return json_build_object('status', 'ok');
end $$;

create or replace function public.admin_set_clinic_status(p_clinic uuid, p_status text)
returns json
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_platform_admin() then
    raise exception 'forbidden';
  end if;
  if p_status not in ('expired', 'cancelled') then
    raise exception 'invalid status';
  end if;
  update public.clinics set plan_status = p_status where id = p_clinic;
  if not found then
    raise exception 'clinic not found';
  end if;
  return json_build_object('status', 'ok');
end $$;

-- 5. Row-level security: writes require an active trial or plan ----------------

drop policy if exists clinics_update on public.clinics;
create policy clinics_update on public.clinics for update to authenticated
  using (public.is_clinic_owner(id) and public.clinic_has_access(id))
  with check (public.is_clinic_owner(id) and public.clinic_has_access(id));

-- clinic_members writes now go only through the SECURITY DEFINER RPCs above.
drop policy if exists members_insert on public.clinic_members;
drop policy if exists members_update on public.clinic_members;
drop policy if exists members_delete on public.clinic_members;
revoke insert, update, delete on public.clinic_members from authenticated;

drop policy if exists patients_insert on public.patients;
create policy patients_insert on public.patients for insert to authenticated
  with check (public.is_clinic_member(clinic_id) and public.clinic_has_access(clinic_id));
drop policy if exists patients_update on public.patients;
create policy patients_update on public.patients for update to authenticated
  using (public.is_clinic_member(clinic_id) and public.clinic_has_access(clinic_id))
  with check (public.is_clinic_member(clinic_id) and public.clinic_has_access(clinic_id));

drop policy if exists appointments_insert on public.appointments;
create policy appointments_insert on public.appointments for insert to authenticated
  with check (public.is_clinic_member(clinic_id) and public.clinic_has_access(clinic_id));
drop policy if exists appointments_update on public.appointments;
create policy appointments_update on public.appointments for update to authenticated
  using (public.is_clinic_member(clinic_id) and public.clinic_has_access(clinic_id))
  with check (public.is_clinic_member(clinic_id) and public.clinic_has_access(clinic_id));

drop policy if exists visits_insert on public.visits;
create policy visits_insert on public.visits for insert to authenticated
  with check (public.is_clinic_member(clinic_id) and public.clinic_has_access(clinic_id));
drop policy if exists visits_update on public.visits;
create policy visits_update on public.visits for update to authenticated
  using (public.is_clinic_member(clinic_id) and public.clinic_has_access(clinic_id))
  with check (public.is_clinic_member(clinic_id) and public.clinic_has_access(clinic_id));

drop policy if exists rx_insert on public.prescription_items;
create policy rx_insert on public.prescription_items for insert to authenticated
  with check (public.is_clinic_member(clinic_id) and public.clinic_has_access(clinic_id));
drop policy if exists rx_update on public.prescription_items;
create policy rx_update on public.prescription_items for update to authenticated
  using (public.is_clinic_member(clinic_id) and public.clinic_has_access(clinic_id))
  with check (public.is_clinic_member(clinic_id) and public.clinic_has_access(clinic_id));
drop policy if exists rx_delete on public.prescription_items;
create policy rx_delete on public.prescription_items for delete to authenticated
  using (public.is_clinic_member(clinic_id) and public.clinic_has_access(clinic_id));

drop policy if exists invoices_insert on public.invoices;
create policy invoices_insert on public.invoices for insert to authenticated
  with check (public.is_clinic_member(clinic_id) and public.clinic_has_access(clinic_id));
drop policy if exists invoices_update on public.invoices;
create policy invoices_update on public.invoices for update to authenticated
  using (public.is_clinic_member(clinic_id) and public.clinic_has_access(clinic_id))
  with check (public.is_clinic_member(clinic_id) and public.clinic_has_access(clinic_id));

drop policy if exists invoice_items_insert on public.invoice_items;
create policy invoice_items_insert on public.invoice_items for insert to authenticated
  with check (public.is_clinic_member(clinic_id) and public.clinic_has_access(clinic_id));
drop policy if exists invoice_items_update on public.invoice_items;
create policy invoice_items_update on public.invoice_items for update to authenticated
  using (public.is_clinic_member(clinic_id) and public.clinic_has_access(clinic_id))
  with check (public.is_clinic_member(clinic_id) and public.clinic_has_access(clinic_id));
drop policy if exists invoice_items_delete on public.invoice_items;
create policy invoice_items_delete on public.invoice_items for delete to authenticated
  using (public.is_clinic_member(clinic_id) and public.clinic_has_access(clinic_id));

drop policy if exists payments_insert on public.payments;
create policy payments_insert on public.payments for insert to authenticated
  with check (public.is_clinic_member(clinic_id) and public.clinic_has_access(clinic_id));

drop policy if exists reminders_insert on public.reminders;
create policy reminders_insert on public.reminders for insert to authenticated
  with check (public.is_clinic_member(clinic_id) and public.clinic_has_access(clinic_id));
drop policy if exists reminders_update on public.reminders;
create policy reminders_update on public.reminders for update to authenticated
  using (public.is_clinic_member(clinic_id) and public.clinic_has_access(clinic_id))
  with check (public.is_clinic_member(clinic_id) and public.clinic_has_access(clinic_id));

drop policy if exists "clinic docs write" on storage.objects;
create policy "clinic docs write" on storage.objects for insert to authenticated
  with check (
    bucket_id = 'clinic-docs'
    and public.is_clinic_member(((storage.foldername(name))[1])::uuid)
    and public.clinic_has_access(((storage.foldername(name))[1])::uuid)
  );
drop policy if exists "clinic docs replace" on storage.objects;
create policy "clinic docs replace" on storage.objects for update to authenticated
  using (
    bucket_id = 'clinic-docs'
    and public.is_clinic_member(((storage.foldername(name))[1])::uuid)
    and public.clinic_has_access(((storage.foldername(name))[1])::uuid)
  )
  with check (
    bucket_id = 'clinic-docs'
    and public.is_clinic_member(((storage.foldername(name))[1])::uuid)
    and public.clinic_has_access(((storage.foldername(name))[1])::uuid)
  );

-- 6. Function privileges --------------------------------------------------------

revoke all on function public.clinic_has_access(uuid) from public, anon;
grant execute on function public.clinic_has_access(uuid) to authenticated;

revoke all on function public.clinic_staff_limit(text) from public, anon;
grant execute on function public.clinic_staff_limit(text) to authenticated;

revoke all on function public.is_platform_admin() from public, anon;
grant execute on function public.is_platform_admin() to authenticated;

revoke all on function public.create_clinic(text) from public, anon;
grant execute on function public.create_clinic(text) to authenticated;

revoke all on function public.next_invoice_no(uuid) from public, anon;
grant execute on function public.next_invoice_no(uuid) to authenticated;

revoke all on function public.add_clinic_member_by_email(uuid, text, member_role) from public, anon;
grant execute on function public.add_clinic_member_by_email(uuid, text, member_role) to authenticated;

revoke all on function public.clinic_set_member_role(uuid, uuid, member_role) from public, anon;
grant execute on function public.clinic_set_member_role(uuid, uuid, member_role) to authenticated;

revoke all on function public.clinic_set_member_active(uuid, uuid, boolean) from public, anon;
grant execute on function public.clinic_set_member_active(uuid, uuid, boolean) to authenticated;

revoke all on function public.clinic_remove_member(uuid, uuid) from public, anon;
grant execute on function public.clinic_remove_member(uuid, uuid) to authenticated;

revoke all on function public.admin_list_clinics() from public, anon;
grant execute on function public.admin_list_clinics() to authenticated;

revoke all on function public.admin_list_payments() from public, anon;
grant execute on function public.admin_list_payments() to authenticated;

revoke all on function public.admin_activate_clinic(uuid, text, integer, numeric, text, uuid) from public, anon;
grant execute on function public.admin_activate_clinic(uuid, text, integer, numeric, text, uuid) to authenticated;

revoke all on function public.admin_reject_payment(uuid) from public, anon;
grant execute on function public.admin_reject_payment(uuid) to authenticated;

revoke all on function public.admin_set_clinic_status(uuid, text) from public, anon;
grant execute on function public.admin_set_clinic_status(uuid, text) to authenticated;
