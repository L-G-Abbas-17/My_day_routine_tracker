-- Non-Gmail Google accounts must never inherit an account through a reused email.
create table public.ros_google_alias (
 google_sub text primary key,
 alias_id uuid not null unique default gen_random_uuid()
);
alter table public.ros_google_alias enable row level security;
revoke all on public.ros_google_alias from public,anon,authenticated;
grant select,insert on public.ros_google_alias to service_role;
create policy alias_backend_only on public.ros_google_alias for select to service_role using (true);