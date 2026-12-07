-- B12 Safety — helper functions + integrity triggers

-- ---------------------------------------------------------------- role helpers
-- SECURITY DEFINER so RLS policies can call them without recursing into profiles RLS.
create or replace function public.my_role() returns public.app_role
language sql stable security definer set search_path = public as $$
  select role from public.profiles where id = auth.uid() and active
$$;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select role = 'admin' from public.profiles where id = auth.uid() and active), false)
$$;

create or replace function public.my_crew_id() returns uuid
language sql stable security definer set search_path = public as $$
  select crew_id from public.profiles where id = auth.uid() and active
$$;

create or replace function public.is_foreman_of(p_crew uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.crews c
    join public.profiles p on p.id = c.foreman_id
    where c.id = p_crew and c.foreman_id = auth.uid() and p.active and p.role in ('foreman', 'admin')
  )
$$;

create or replace function public.led_crew_ids() returns setof uuid
language sql stable security definer set search_path = public as $$
  select c.id from public.crews c where c.foreman_id = auth.uid()
$$;

-- ---------------------------------------------------------------- append-only
create or replace function public.forbid_mutation() returns trigger
language plpgsql as $$
begin
  raise exception 'append_only: % rows cannot be changed or deleted; insert a correction instead', tg_table_name
    using errcode = 'P0001';
end $$;

do $$
declare t text;
begin
  foreach t in array array['signatures', 'meetings', 'talk_versions', 'talk_assignments', 'weekly_releases'] loop
    execute format('create trigger %I_no_update_delete before update or delete on public.%I
                    for each row execute function public.forbid_mutation()', t, t);
    execute format('create trigger %I_no_truncate before truncate on public.%I
                    for each statement execute function public.forbid_mutation()', t, t);
  end loop;
end $$;

-- ---------------------------------------------------------------- signatures: fill + quiz gate
create or replace function public.signatures_before_insert() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_key   smallint[];
  v_score smallint := 0;
  v_m     public.meetings%rowtype;
  v_orig  public.signatures%rowtype;
  i       int;
begin
  -- server clock + real submitter, never trusted from the device
  new.received_at := now();
  if auth.uid() is not null then
    new.submitted_by := auth.uid();
  end if;

  if new.corrects_signature_id is not null then
    select * into v_orig from public.signatures where id = new.corrects_signature_id;
    if new.employee_id is distinct from v_orig.employee_id or new.guest_name is distinct from v_orig.guest_name then
      raise exception 'correction_must_keep_person' using errcode = 'P0001';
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
    -- crew context always comes from the meeting
    new.crew_id    := v_m.crew_id;
    new.foreman_id := v_m.foreman_id;
    new.jobsite_id := v_m.jobsite_id;
    -- D4: no quiz in Crew Sign Mode
    if new.quiz_answers is not null then
      raise exception 'crew_mode_has_no_quiz' using errcode = 'P0001';
    end if;
    new.quiz_score := null;
  else
    -- individual: quiz must be 3/3, scored here against the answer key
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
    -- crew/foreman context at time of signing (history-safe)
    if new.crew_id is null then
      select crew_id into new.crew_id from public.profiles where id = new.employee_id;
    end if;
    if new.foreman_id is null and new.crew_id is not null then
      select foreman_id into new.foreman_id from public.crews where id = new.crew_id;
    end if;
    if new.jobsite_id is null and new.crew_id is not null then
      select default_jobsite_id into new.jobsite_id from public.crews where id = new.crew_id;
    end if;
  end if;
  return new;
end $$;

create trigger signatures_fill_and_gate before insert on public.signatures
  for each row execute function public.signatures_before_insert();

-- ---------------------------------------------------------------- meetings: server clock
create or replace function public.meetings_before_insert() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.received_at := now();
  if auth.uid() is not null then new.submitted_by := auth.uid(); end if;
  return new;
end $$;
create trigger meetings_fill before insert on public.meetings
  for each row execute function public.meetings_before_insert();

-- ---------------------------------------------------------------- profiles: non-admins may only change language
create or replace function public.profiles_guard_update() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or public.is_admin() then
    return new;  -- service role / admin
  end if;
  if (new.id, new.full_name, new.phone, new.role, new.crew_id, new.employee_number, new.active)
     is distinct from
     (old.id, old.full_name, old.phone, old.role, old.crew_id, old.employee_number, old.active) then
    raise exception 'only preferred_language can be changed' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger profiles_guard before update on public.profiles
  for each row execute function public.profiles_guard_update();

-- ---------------------------------------------------------------- effective talk for a crew & week
-- Latest crew override wins, else latest company-wide row.
create or replace function public.effective_talk(p_week date, p_crew uuid) returns uuid
language sql stable set search_path = public as $$
  select talk_id from public.talk_assignments
  where week_start = p_week and (crew_id = p_crew or crew_id is null)
  order by (crew_id is not null) desc, created_at desc
  limit 1
$$;
