-- Routine OS 3.8.0. Run once in a dedicated Supabase project.
begin;
create table if not exists public.ros_versions (
 owner_id uuid primary key references auth.users(id) on delete cascade,
 revision bigint not null default 0
);
create table if not exists public.ros_records (
 owner_id uuid not null references auth.users(id) on delete cascade,
 record_key text not null check(length(record_key) between 1 and 96),
 payload jsonb not null,
 updated_at timestamptz not null default now(),
 primary key(owner_id,record_key)
);
alter table public.ros_versions enable row level security;
alter table public.ros_records enable row level security;
revoke all on public.ros_versions,public.ros_records from public,anon,authenticated;
grant select,insert,update on public.ros_versions to authenticated;
grant select,insert,update,delete on public.ros_records to authenticated;
drop policy if exists ros_version_self on public.ros_versions;
create policy ros_version_self on public.ros_versions for all to authenticated
 using (owner_id=(select auth.uid())) with check (owner_id=(select auth.uid()));
drop policy if exists ros_record_self on public.ros_records;
create policy ros_record_self on public.ros_records for all to authenticated
 using (owner_id=(select auth.uid())) with check (owner_id=(select auth.uid()));

-- A stale client receives a consistent snapshot instead of overwriting newer rows.
create or replace function public.ros_sync_v1(expected bigint, changes jsonb)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
 me uuid := auth.uid();
 rev bigint;
begin
 if me is null or changes is null or jsonb_typeof(changes) <> 'object' then
   raise exception 'Invalid session or payload';
 end if;
 insert into public.ros_versions(owner_id) values(me) on conflict do nothing;
 select revision into strict rev from public.ros_versions where owner_id=me for update;
 if expected is distinct from rev then
   return jsonb_build_object('revision',rev,'records',coalesce(
     (select jsonb_object_agg(record_key,payload) from public.ros_records where owner_id=me),'{}'::jsonb));
 end if;
 if changes <> '{}'::jsonb then
   delete from public.ros_records r using jsonb_each(changes) e
    where r.owner_id=me and r.record_key=e.key and e.value='null'::jsonb;
   insert into public.ros_records(owner_id,record_key,payload)
    select me,e.key,e.value from jsonb_each(changes) e where e.value <> 'null'::jsonb
    on conflict(owner_id,record_key) do update set payload=excluded.payload, updated_at=now();
   update public.ros_versions set revision=revision+1 where owner_id=me returning revision into rev;
 end if;
 return jsonb_build_object('revision',rev);
end; $$;
revoke all on function public.ros_sync_v1(bigint,jsonb) from public,anon;
grant execute on function public.ros_sync_v1(bigint,jsonb) to authenticated;
commit;
