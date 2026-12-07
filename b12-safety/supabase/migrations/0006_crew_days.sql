-- Per-crew calendar exceptions for the 10-working-day clock (PLAN "Working days" REVIEW item).
-- worked = true: a day the crew worked that is normally off (Saturday, holiday).
-- worked = false: a normal workday the crew did not work (rain-out, no work).
create table public.crew_days (
  crew_id    uuid not null references public.crews(id),
  date       date not null,
  worked     boolean not null,
  note       text,
  created_by uuid references public.profiles(id) default auth.uid(),
  created_at timestamptz not null default now(),
  primary key (crew_id, date)
);
alter table public.crew_days enable row level security;
revoke all on public.crew_days from anon;
grant select, insert, update, delete on public.crew_days to authenticated;
grant all on public.crew_days to service_role;

create policy crew_days_read on public.crew_days for select to authenticated
  using (public.is_admin() or public.is_foreman_of(crew_id));
create policy crew_days_ins on public.crew_days for insert to authenticated with check (public.is_admin());
create policy crew_days_upd on public.crew_days for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy crew_days_del on public.crew_days for delete to authenticated using (public.is_admin());
