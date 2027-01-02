begin;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('routine-media','routine-media',false,5242880,array['image/jpeg'])
on conflict (id) do nothing;
do $$ begin
 if not exists(select 1 from storage.buckets where id='routine-media' and public=false) then raise exception 'Expected private bucket'; end if;
end $$;
create policy ros_media_select on storage.objects for select to authenticated using (bucket_id='routine-media' and (storage.foldername(name))[1]=(select auth.uid()::text) and name ~ '^[a-f0-9-]+/photo_[a-z0-9]+[.]jpg$') ;
create policy ros_media_insert on storage.objects for insert to authenticated  with check (bucket_id='routine-media' and (storage.foldername(name))[1]=(select auth.uid()::text) and name ~ '^[a-f0-9-]+/photo_[a-z0-9]+[.]jpg$');
create policy ros_media_update on storage.objects for update to authenticated using (bucket_id='routine-media' and (storage.foldername(name))[1]=(select auth.uid()::text) and name ~ '^[a-f0-9-]+/photo_[a-z0-9]+[.]jpg$') with check (bucket_id='routine-media' and (storage.foldername(name))[1]=(select auth.uid()::text) and name ~ '^[a-f0-9-]+/photo_[a-z0-9]+[.]jpg$');
create policy ros_media_delete on storage.objects for delete to authenticated using (bucket_id='routine-media' and (storage.foldername(name))[1]=(select auth.uid()::text) and name ~ '^[a-f0-9-]+/photo_[a-z0-9]+[.]jpg$') ;
commit;