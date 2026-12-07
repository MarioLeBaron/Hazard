-- B12 Safety — core schema
-- Single company. All timestamps timestamptz. IDs uuid.

create type public.app_role as enum ('employee', 'foreman', 'admin');
create type public.app_lang as enum ('en', 'es');
create type public.signature_mode as enum ('individual', 'crew');
create type public.identity_method as enum ('pin_session', 'crew_name_tap', 'crew_pin', 'guest');
create type public.assignment_source as enum ('auto', 'override');
create type public.hazard_status as enum ('new', 'seen', 'closed');
create type public.export_kind as enum ('meeting_pdf', 'weekly_csv', 'weekly_pdf', 'drive_upload');

-- ---------------------------------------------------------------- settings
create table public.company_settings (
  id                  int primary key default 1 check (id = 1),
  company_name        text not null default 'B12',
  timezone            text not null default 'America/Los_Angeles',
  logo_path           text,
  rotation_start_week date not null default date '2027-01-04' check (extract(isodow from rotation_start_week) = 1),
  crew_pin_required   boolean not null default false,
  overdue_amber_days  int not null default 8,
  overdue_red_days    int not null default 10,
  drive_folder_id     text,
  updated_at          timestamptz not null default now()
);
insert into public.company_settings (id) values (1);

create table public.holidays (
  date    date primary key,
  name_en text not null,
  name_es text not null
);

-- ---------------------------------------------------------------- people & places
create table public.jobsites (
  id         uuid primary key default gen_random_uuid(),
  name       text not null,
  address    text,
  lat        numeric(9,6),
  lng        numeric(9,6),
  active     boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.crews (
  id                 uuid primary key default gen_random_uuid(),
  name               text not null,
  foreman_id         uuid,                       -- fk added after profiles
  default_jobsite_id uuid references public.jobsites(id),
  active             boolean not null default true,
  created_at         timestamptz not null default now()
);

create table public.profiles (
  id                 uuid primary key references auth.users(id) on delete restrict,
  full_name          text not null check (length(trim(full_name)) > 0),
  phone              text not null unique check (phone ~ '^\+[1-9][0-9]{7,14}$'),
  role               public.app_role not null default 'employee',
  crew_id            uuid references public.crews(id),
  preferred_language public.app_lang not null default 'en',
  employee_number    text,
  active             boolean not null default true,
  created_at         timestamptz not null default now()
);
alter table public.crews
  add constraint crews_foreman_fk foreign key (foreman_id) references public.profiles(id);

-- PIN hashes: never readable by clients (RLS on, no policies). Server route only.
create table public.auth_pins (
  profile_id      uuid primary key references public.profiles(id),
  pin_hash        text not null,
  failed_attempts int not null default 0,
  locked_until    timestamptz,
  must_change     boolean not null default false,
  updated_at      timestamptz not null default now()
);

-- ---------------------------------------------------------------- talks
create table public.talks (
  id                 uuid primary key default gen_random_uuid(),
  number             int not null unique check (number > 0),
  slug               text not null unique check (slug ~ '^[a-z0-9-]+$'),
  category           text not null,
  current_version_id uuid,                       -- fk added after talk_versions
  active             boolean not null default true,
  created_at         timestamptz not null default now()
);

-- Immutable. Editing a talk = inserting a new version.
create table public.talk_versions (
  id            uuid primary key default gen_random_uuid(),
  talk_id       uuid not null references public.talks(id),
  version       int not null check (version > 0),
  cal_osha_refs text[] not null default '{}',
  content       jsonb not null,                  -- { en: TalkContent, es: TalkContent }
  quiz_key      smallint[] not null check (array_length(quiz_key, 1) = 3),
  review_notes  text[] not null default '{}',
  published_at  timestamptz not null default now(),
  created_by    uuid references public.profiles(id),
  unique (talk_id, version),
  check (content ? 'en' and content ? 'es')
);
alter table public.talks
  add constraint talks_current_version_fk foreign key (current_version_id) references public.talk_versions(id);

-- Rotation proposals + per-crew overrides (append-only; latest row wins).
create table public.talk_assignments (
  id         uuid primary key default gen_random_uuid(),
  week_start date not null check (extract(isodow from week_start) = 1),
  crew_id    uuid references public.crews(id),   -- null = company-wide
  talk_id    uuid not null references public.talks(id),
  source     public.assignment_source not null,
  reason     text,
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  check (source = 'auto' or (reason is not null and length(trim(reason)) > 0))
);
create index talk_assignments_week_idx on public.talk_assignments (week_start, crew_id, created_at desc);

-- Safety Manager "Send this week's talk". Employees only see released weeks.
create table public.weekly_releases (
  id         uuid primary key default gen_random_uuid(),
  week_start date not null unique check (extract(isodow from week_start) = 1),
  sent_by    uuid not null references public.profiles(id),
  sent_at    timestamptz not null default now(),
  note_en    text,
  note_es    text
);

-- ---------------------------------------------------------------- records (append-only)
-- Foreman-led toolbox meeting. This is what resets the T8 CCR 1509(e) clock.
create table public.meetings (
  id                  uuid primary key,          -- generated on device (idempotent sync)
  talk_version_id     uuid not null references public.talk_versions(id),
  crew_id             uuid not null references public.crews(id),
  jobsite_id          uuid not null references public.jobsites(id),
  foreman_id          uuid not null references public.profiles(id),
  language            public.app_lang not null,
  started_at          timestamptz not null,
  ended_at            timestamptz not null,
  received_at         timestamptz not null default now(),
  gps_lat             numeric(9,6),
  gps_lng             numeric(9,6),
  gps_accuracy_m      numeric,
  device_info         jsonb not null default '{}',
  discussion_notes    text,
  submitted_by        uuid references public.profiles(id),
  corrects_meeting_id uuid references public.meetings(id),
  correction_note     text,
  check (ended_at >= started_at),
  check (corrects_meeting_id is null or (correction_note is not null and length(trim(correction_note)) > 0))
);
create index meetings_crew_idx on public.meetings (crew_id, started_at desc);

create table public.signatures (
  id                    uuid primary key,        -- generated on device (idempotent sync)
  mode                  public.signature_mode not null,
  meeting_id            uuid references public.meetings(id),
  employee_id           uuid references public.profiles(id),
  guest_name            text,
  is_guest              boolean generated always as (employee_id is null) stored,
  talk_version_id       uuid not null references public.talk_versions(id),
  jobsite_id            uuid references public.jobsites(id),
  foreman_id            uuid references public.profiles(id),
  crew_id               uuid references public.crews(id),
  language              public.app_lang not null,
  quiz_answers          smallint[],
  quiz_score            smallint,                -- computed by trigger, never trusted from client
  quiz_attempts         smallint not null default 1 check (quiz_attempts >= 1),
  signature_path        text not null,
  signature_sha256      text not null check (signature_sha256 ~ '^[0-9a-f]{64}$'),
  signed_at             timestamptz not null,
  received_at           timestamptz not null default now(),
  gps_lat               numeric(9,6),
  gps_lng               numeric(9,6),
  gps_accuracy_m        numeric,
  device_info           jsonb not null default '{}',
  identity_method       public.identity_method not null,
  submitted_by          uuid references public.profiles(id),
  corrects_signature_id uuid references public.signatures(id),
  correction_note       text,
  -- exactly one of employee / guest
  check ((employee_id is null) <> (guest_name is null)),
  check (guest_name is null or length(trim(guest_name)) > 0),
  -- guests only in crew mode, and identity_method must say so
  check (employee_id is not null or mode = 'crew'),
  check ((identity_method = 'guest') = (employee_id is null)),
  -- crew signatures belong to a meeting; individual ones don't
  check ((mode = 'crew') = (meeting_id is not null)),
  check (mode = 'crew' or identity_method = 'pin_session'),
  check (corrects_signature_id is null or (correction_note is not null and length(trim(correction_note)) > 0))
);
create index signatures_employee_idx on public.signatures (employee_id, signed_at desc);
create index signatures_meeting_idx on public.signatures (meeting_id);
create index signatures_crew_idx on public.signatures (crew_id, signed_at desc);

-- ---------------------------------------------------------------- phase 2 stub + logs
create table public.hazard_reports (
  id          uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references public.profiles(id),
  jobsite_id  uuid references public.jobsites(id),
  note        text not null,
  photo_path  text,
  gps_lat     numeric(9,6),
  gps_lng     numeric(9,6),
  status      public.hazard_status not null default 'new',
  created_at  timestamptz not null default now()
);

create table public.export_log (
  id         uuid primary key default gen_random_uuid(),
  kind       public.export_kind not null,
  params     jsonb not null default '{}',
  file_path  text,
  status     text not null default 'ok',
  error      text,
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now()
);
