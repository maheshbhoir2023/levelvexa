-- =============================================================================
-- LevelVexa · Phase 2 · 003 · Storage for featured images
-- Public read (images appear on the public site); only admins can upload/replace/delete.
-- =============================================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('article-images', 'article-images', true, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

create policy "Admins upload article images"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'article-images' and (select public.is_admin()));

create policy "Admins update article images"
  on storage.objects for update to authenticated
  using (bucket_id = 'article-images' and (select public.is_admin()))
  with check (bucket_id = 'article-images' and (select public.is_admin()));

create policy "Admins delete article images"
  on storage.objects for delete to authenticated
  using (bucket_id = 'article-images' and (select public.is_admin()));

-- Listing the bucket is admin-only; public URLs still work for everyone because the bucket is public.
create policy "Admins list article images"
  on storage.objects for select to authenticated
  using (bucket_id = 'article-images' and (select public.is_admin()));
