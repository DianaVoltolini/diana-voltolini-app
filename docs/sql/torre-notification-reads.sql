create table if not exists public.torre_notification_reads (admin_id uuid not null references public.profiles(id) on delete cascade, event_key text not null, read_at timestamptz not null default now(), primary key(admin_id,event_key));
alter table public.torre_notification_reads enable row level security;
revoke all on public.torre_notification_reads from public, anon, authenticated;
grant select,insert,update on public.torre_notification_reads to service_role;