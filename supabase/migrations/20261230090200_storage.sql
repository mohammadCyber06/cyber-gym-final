-- Machine images: public read by URL, reception-only writes, type and size limited.
-- A public bucket serves object URLs without a select policy, so anonymous listing stays impossible.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('machine-images', 'machine-images', true, 2097152, array['image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

create policy machine_images_reception_select on storage.objects for select to authenticated
  using (bucket_id = 'machine-images' and (select private.is_reception()));

create policy machine_images_reception_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'machine-images' and (select private.is_reception()));

create policy machine_images_reception_delete on storage.objects for delete to authenticated
  using (bucket_id = 'machine-images' and (select private.is_reception()));
