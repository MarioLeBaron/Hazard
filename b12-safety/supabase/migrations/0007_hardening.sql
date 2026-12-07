-- Security hardening after review (Dec 2026).
-- 1) Atomic PIN attempt counter (parallel guesses can't skip the lockout)
-- 2) Deactivated / demoted people lose access everywhere, not just in the app's API
-- 3) Signature rows written straight to the API get the same checks as /api/sync

-- ---------------------------------------------------------------- 1. PIN attempts
-- Counts the attempt BEFORE the PIN is checked, in one locked step. The server resets it on success.
create or replace function public.pin_attempt(p_profile uuid, p_max int default 5, p_lock_minutes int default 15)
returns table (allowed boolean, attempts int, locked_until timestamptz)
language plpgsql security definer set search_path = public as $$
declare r public.auth_pins%rowtype;
begin
  select * into r from public.auth_pins where profile_id = p_profile for update;
  if not found then
    return query select false, 0, null::timestamptz; return;
  end if;
  if r.locked_until is not null and r.locked_until > now() then
    return query select false, r.failed_attempts, r.locked_until; return;
  end if;
  if r.locked_until is not null then r.failed_attempts := 0; end if;  -- lock expired: fresh start
  update public.auth_pins a set
    failed_attempts = r.failed_attempts + 1,
    locked_until = case when r.failed_attempts + 1 >= p_max then now() + make_interval(mins => p_lock_minutes) else null end,
    updated_at = now()
  where a.profile_id = p_profile;
  return query select true, r.failed_attempts + 1,
    case when r.failed_attempts + 1 >= p_max then now() + make_interval(mins => p_lock_minutes) else null::timestamptz end;
end $$;
revoke all on function public.pin_attempt(uuid, int, int) from public, anon, authenticated;
grant execute on function public.pin_attempt(uuid, int, int) to service_role;

-- ---------------------------------------------------------------- 2. active-only access
create or replace function public.is_active() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select active from public.profiles where id = auth.uid()), false)
$$;

create or replace function public.led_crew_ids() returns setof uuid
language sql stable security definer set search_path = public as $$
  select c.id from public.crews c join public.profiles p on p.id = c.foreman_id
  where c.foreman_id = auth.uid() and p.active and p.role in ('foreman', 'admin')
$$;

drop policy if exists signatures_ins on public.signatures;
create policy signatures_ins on public.signatures for insert to authenticated
  with check (
    (corrects_signature_id is null and mode = 'individual' and employee_id = auth.uid() and public.is_active())
    or (corrects_signature_id is null and mode = 'crew'
        and exists (select 1 from public.meetings m where m.id = meeting_id and public.is_foreman_of(m.crew_id)))
    or (corrects_signature_id is not null and public.is_admin())
  );

drop policy if exists hazards_ins on public.hazard_reports;
create policy hazards_ins on public.hazard_reports for insert to authenticated
  with check (reporter_id = auth.uid() and status = 'new' and public.is_active());

drop policy if exists meetings_read on public.meetings;
create policy meetings_read on public.meetings for select to authenticated
  using (
    public.is_admin()
    or (foreman_id = auth.uid() and public.is_active())
    or public.is_foreman_of(crew_id)
    or exists (select 1 from public.signatures s where s.meeting_id = meetings.id and s.employee_id = auth.uid())
  );

drop policy if exists profiles_upd on public.profiles;
create policy profiles_upd on public.profiles for update to authenticated
  using ((id = auth.uid() and public.is_active()) or public.is_admin())
  with check ((id = auth.uid() and public.is_active()) or public.is_admin());

-- ---------------------------------------------------------------- 3. signature checks
create or replace function public.signatures_before_insert() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_key   smallint[];
  v_score smallint := 0;
  v_m     public.meetings%rowtype;
  v_orig  public.signatures%rowtype;
  v_user  boolean := auth.uid() is not null;  -- false = server/service role (seed, imports)
  i       int;
begin
  new.received_at := now();
  if v_user then
    new.submitted_by := auth.uid();
  end if;

  if new.corrects_signature_id is not null then
    select * into v_orig from public.signatures where id = new.corrects_signature_id;
    if new.employee_id is distinct from v_orig.employee_id or new.guest_name is distinct from v_orig.guest_name then
      raise exception 'correction_must_keep_person' using errcode = 'P0001';
    end if;
  elsif v_user then
    -- same rules as /api/sync, so writing straight to the API gains nothing
    if new.identity_method = 'crew_pin' then
      raise exception 'crew_pin_not_enabled' using errcode = 'P0001';
    end if;
    if new.signed_at > now() + interval '10 minutes' or new.signed_at < now() - interval '30 days' then
      raise exception 'signed_at_out_of_range' using errcode = 'P0001';
    end if;
    if new.signature_path !~ ('^[0-9]{4}/[0-9]{2}/' || new.id::text || '\.png$')
       or not exists (select 1 from storage.objects o where o.bucket_id = 'signatures' and o.name = new.signature_path) then
      raise exception 'signature_image_missing' using errcode = 'P0001';
    end if;
    if exists (select 1 from public.signatures s where s.signature_sha256 = new.signature_sha256 and s.id <> new.id) then  -- same id = a retry; the primary key answers 'duplicate'
      raise exception 'duplicate_signature_image' using errcode = 'P0001';
    end if;
  end if;

  if new.mode = 'crew' then
    select * into v_m from public.meetings where id = new.meeting_id;
    if not found then
      raise exception 'meeting_not_found: sync the meeting before its signatures' using errcode = 'P0001';
    end if;
    if new.talk_version_id <> v_m.talk_version_id then
      raise exception 'talk_version_mismatch' using errcode = 'P0001';
    end if;
    if v_user and new.corrects_signature_id is null and new.employee_id is not null
       and not exists (select 1 from public.profiles p where p.id = new.employee_id and p.crew_id = v_m.crew_id and p.active) then
      raise exception 'not_on_crew' using errcode = 'P0001';
    end if;
    new.crew_id    := v_m.crew_id;
    new.foreman_id := v_m.foreman_id;
    new.jobsite_id := v_m.jobsite_id;
    if new.quiz_answers is not null then
      raise exception 'crew_mode_has_no_quiz' using errcode = 'P0001';
    end if;
    new.quiz_score := null;
  else
    select quiz_key into v_key from public.talk_versions where id = new.talk_version_id;
    if new.quiz_answers is null or coalesce(array_length(new.quiz_answers, 1), 0) <> 3 then
      raise exception 'quiz_required: 3 answers needed' using errcode = 'P0001';
    end if;
    for i in 1..3 loop
      if new.quiz_answers[i] = v_key[i] then v_score := v_score + 1; end if;
    end loop;
    new.quiz_score := v_score;
    if v_score < 3 then
      raise exception 'quiz_not_passed: score %/3', v_score using errcode = 'P0001';
    end if;
    -- crew/foreman/jobsite always come from the person's profile (never from the device)
    select crew_id into new.crew_id from public.profiles where id = new.employee_id;
    new.foreman_id := null;
    new.jobsite_id := null;
    if new.crew_id is not null then
      select foreman_id, default_jobsite_id into new.foreman_id, new.jobsite_id from public.crews where id = new.crew_id;
    end if;
  end if;
  return new;
end $$;
