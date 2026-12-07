-- B12 Safety — Storage buckets + policies
-- signatures: private, written ONLY by the server (/api/sync, service role). No client insert/update/delete.
-- videos: public read (not sensitive; lets the service worker cache one week's file). One file per talk per language:
--         videos/NN-slug/en.mp4, videos/NN-slug/es.mp4
-- hazard-photos: private, users upload into their own folder {uid}/...
-- reports: private, admin only.

insert into storage.buckets (id, name, public) values
  ('signatures', 'signatures', false),
  ('videos', 'videos', true),
  ('hazard-photos', 'hazard-photos', false),
  ('reports', 'reports', false)
on conflict (id) do nothing;

create policy sig_read on storage.objects for select to authenticated
  using (
    bucket_id = 'signatures' and (
      public.is_admin()
      or exists (
        select 1 from public.signatures s
        where s.signature_path = storage.objects.name
          and (s.employee_id = auth.uid() or public.is_foreman_of(s.crew_id))
      )
    )
  );

create policy videos_admin_ins on storage.objects for insert to authenticated
  with check (bucket_id = 'videos' and public.is_admin());

create policy hazard_photo_ins on storage.objects for insert to authenticated
  with check (bucket_id = 'hazard-photos' and (storage.foldername(name))[1] = auth.uid()::text);
create policy hazard_photo_read on storage.objects for select to authenticated
  using (bucket_id = 'hazard-photos' and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin()));

create policy reports_admin on storage.objects for all to authenticated
  using (bucket_id = 'reports' and public.is_admin()) with check (bucket_id = 'reports' and public.is_admin());
