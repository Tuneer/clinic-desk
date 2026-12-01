-- 0008_storage.sql — private bucket, folder-per-clinic policies

insert into storage.buckets (id, name, public)
values ('clinic-docs', 'clinic-docs', false)
on conflict do nothing;

-- Object path convention: {clinic_id}/prescriptions/{visit_id}.pdf
create policy "clinic docs read" on storage.objects for select to authenticated
  using (
    bucket_id = 'clinic-docs'
    and public.is_clinic_member(((storage.foldername(name))[1])::uuid)
  );

create policy "clinic docs write" on storage.objects for insert to authenticated
  with check (
    bucket_id = 'clinic-docs'
    and public.is_clinic_member(((storage.foldername(name))[1])::uuid)
  );

create policy "clinic docs replace" on storage.objects for update to authenticated
  using (
    bucket_id = 'clinic-docs'
    and public.is_clinic_member(((storage.foldername(name))[1])::uuid)
  );
