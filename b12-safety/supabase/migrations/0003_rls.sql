-- B12 Safety — Row Level Security
-- Employee: own records. Foreman: crews they lead. Admin: everything.

alter table public.company_settings enable row level security;
alter table public.holidays         enable row level security;
alter table public.jobsites         enable row level security;
alter table public.crews            enable row level security;
alter table public.profiles         enable row level security;
alter table public.auth_pins        enable row level security;  -- no policies on purpose
alter table public.talks            enable row level security;
alter table public.talk_versions    enable row level security;
alter table public.talk_assignments enable row level security;
alter table public.weekly_releases  enable row level security;
alter table public.meetings         enable row level security;
alter table public.signatures       enable row level security;
alter table public.hazard_reports   enable row level security;
alter table public.export_log       enable row level security;

-- Grants: nothing for anon; authenticated gets table access, RLS decides rows.
revoke all on all tables in schema public from anon;
revoke all on public.auth_pins from anon, authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
revoke all on public.auth_pins from authenticated;
-- append-only tables: no update/delete/truncate even before RLS
revoke update, delete, truncate on public.signatures, public.meetings, public.talk_versions,
  public.talk_assignments, public.weekly_releases from authenticated;

-- ---------------------------------------------------------------- reference data
create policy settings_read  on public.company_settings for select to authenticated using (true);
create policy settings_admin on public.company_settings for update to authenticated using (public.is_admin()) with check (public.is_admin());

create policy holidays_read  on public.holidays for select to authenticated using (true);
create policy holidays_ins   on public.holidays for insert to authenticated with check (public.is_admin());
create policy holidays_upd   on public.holidays for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy holidays_del   on public.holidays for delete to authenticated using (public.is_admin());

create policy jobsites_read on public.jobsites for select to authenticated using (active or public.is_admin());
create policy jobsites_ins  on public.jobsites for insert to authenticated with check (public.is_admin());
create policy jobsites_upd  on public.jobsites for update to authenticated using (public.is_admin()) with check (public.is_admin());

create policy crews_read on public.crews for select to authenticated
  using (public.is_admin() or foreman_id = auth.uid() or id = public.my_crew_id());
create policy crews_ins  on public.crews for insert to authenticated with check (public.is_admin());
create policy crews_upd  on public.crews for update to authenticated using (public.is_admin()) with check (public.is_admin());

-- ---------------------------------------------------------------- people
create policy profiles_read on public.profiles for select to authenticated
  using (id = auth.uid() or public.is_admin() or crew_id in (select public.led_crew_ids()));
create policy profiles_ins  on public.profiles for insert to authenticated with check (public.is_admin());
-- column guard is in trigger profiles_guard (non-admins: preferred_language only)
create policy profiles_upd  on public.profiles for update to authenticated
  using (id = auth.uid() or public.is_admin()) with check (id = auth.uid() or public.is_admin());

-- ---------------------------------------------------------------- talks
create policy talks_read on public.talks for select to authenticated using (active or public.is_admin());
create policy talks_ins  on public.talks for insert to authenticated with check (public.is_admin());
create policy talks_upd  on public.talks for update to authenticated using (public.is_admin()) with check (public.is_admin());

create policy talk_versions_read on public.talk_versions for select to authenticated using (true);
create policy talk_versions_ins  on public.talk_versions for insert to authenticated with check (public.is_admin());

-- employees only see weeks the Safety Manager has sent
create policy assignments_read on public.talk_assignments for select to authenticated
  using (
    public.is_admin()
    or public.my_role() = 'foreman'
    or exists (select 1 from public.weekly_releases r where r.week_start = talk_assignments.week_start)
  );
create policy assignments_ins on public.talk_assignments for insert to authenticated with check (public.is_admin());

create policy releases_read on public.weekly_releases for select to authenticated using (true);
create policy releases_ins  on public.weekly_releases for insert to authenticated
  with check (public.is_admin() and sent_by = auth.uid());

-- ---------------------------------------------------------------- records
create policy meetings_ins on public.meetings for insert to authenticated
  with check (
    (corrects_meeting_id is null and foreman_id = auth.uid() and public.is_foreman_of(crew_id))
    or (corrects_meeting_id is not null and public.is_admin())
  );
create policy meetings_read on public.meetings for select to authenticated
  using (
    public.is_admin()
    or foreman_id = auth.uid()
    or public.is_foreman_of(crew_id)
    or exists (select 1 from public.signatures s where s.meeting_id = meetings.id and s.employee_id = auth.uid())
  );

create policy signatures_ins on public.signatures for insert to authenticated
  with check (
    (corrects_signature_id is null and mode = 'individual' and employee_id = auth.uid())
    or (corrects_signature_id is null and mode = 'crew'
        and exists (select 1 from public.meetings m where m.id = meeting_id and public.is_foreman_of(m.crew_id)))
    or (corrects_signature_id is not null and public.is_admin())
  );
create policy signatures_read on public.signatures for select to authenticated
  using (employee_id = auth.uid() or public.is_admin() or public.is_foreman_of(crew_id));

-- ---------------------------------------------------------------- hazards + logs
create policy hazards_ins on public.hazard_reports for insert to authenticated
  with check (reporter_id = auth.uid() and status = 'new');
create policy hazards_read on public.hazard_reports for select to authenticated
  using (
    reporter_id = auth.uid() or public.is_admin()
    or exists (select 1 from public.profiles p where p.id = hazard_reports.reporter_id and p.crew_id in (select public.led_crew_ids()))
  );
create policy hazards_upd on public.hazard_reports for update to authenticated
  using (public.is_admin()) with check (public.is_admin());

create policy export_log_admin on public.export_log for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
