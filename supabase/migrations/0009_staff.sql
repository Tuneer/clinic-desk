-- 0009_staff.sql — owner-only staff invite by email
-- profiles RLS hides non-co-members, so looking up a user by email needs a
-- SECURITY DEFINER RPC that first checks the caller is an active owner.

create or replace function public.add_clinic_member_by_email(
  p_clinic uuid,
  p_email text,
  p_role member_role
) returns json
language plpgsql security definer set search_path = public as $$
declare
  v_user uuid;
  v_name text;
begin
  if not public.is_clinic_owner(p_clinic) then
    return json_build_object('status', 'forbidden');
  end if;
  if p_role not in ('doctor', 'receptionist') then
    return json_build_object('status', 'invalid_role');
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

revoke all on function public.add_clinic_member_by_email(uuid, text, member_role) from public;
grant execute on function public.add_clinic_member_by_email(uuid, text, member_role) to authenticated;
