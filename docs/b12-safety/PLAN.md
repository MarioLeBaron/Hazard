# B12 Safety — Plan + Data Model (v0.1, for approval)

> Status: **APPROVED v0.2 (2026-12-07)** — D4 changed (no crew quiz), D6 changed (per-week video download + safety manager sends weekly). Phase 1 ✅ · Phase 2 ✅ ([demo](PHASE-2-DEMO.md)) · Phase 3 ✅ ([demo](PHASE-3-DEMO.md)) · Phase 4 ✅ ([demo](PHASE-4-DEMO.md)) · Phase 5 ✅ ([demo](PHASE-5-DEMO.md))
> Purpose: phone-first toolbox-talk sign-off app that **supplements** foreman-led meetings under Cal/OSHA T8 CCR 1509(e). It does not replace them.

---

## 1. Key decisions (my recommendations — confirm or change)

| # | Decision | Recommendation | Why |
|---|----------|----------------|-----|
| D1 | Where the code lives | New folder `b12-safety/` in this repo (Vercel "Root Directory" = `b12-safety`) | Repo already holds an unrelated breathing script. Clean split, nothing deleted. A separate repo is also fine. |
| D2 | Phone + 4-digit PIN login | Custom login route: PIN checked server-side (bcrypt hash) → Supabase session minted server-side. **Lockout: 5 bad tries = 15 min lock.** No SMS. | Supabase has no native PIN login; SMS OTP costs money + needs Twilio. A 4-digit PIN (10,000 combos) is only safe with lockout. |
| D3 | What counts for 1509(e) "days since last talk" | **Only foreman-led Crew Sign Mode meetings.** Individual phone sign-offs = training record, but do NOT reset the crew's 10-day clock. | 1509(e) requires *supervisory* employees to conduct the meeting. Self-study on a phone isn't that. |
| D4 | Quiz in Crew Sign Mode | ✅ **APPROVED: OFF.** No quiz in Crew Sign Mode. Quiz (3/3) only in individual phone flow. | Keeps meetings fast. Foreman leads discussion instead. |
| D5 | Identity check in Crew Sign Mode | Worker taps their name → signs. **Optional PIN** (admin toggle, needs signal). Record stores `identity_method`. | Offline PIN check would require caching PIN hashes on the tablet — 4-digit hashes crack in seconds. Paper sign-in sheets have no ID check either. |
| D6 | Video hosting + weekly send | ✅ **APPROVED w/ change:** one separate MP4 per talk per language (720p, ~15 MB) in Supabase Storage. Device only ever holds **that week's** video. Auto-download on Wi-Fi + **"Download this week's video" button that works on cell data** (shows size first). Old week's video auto-removed. **Safety Manager presses "Send this week's talk"** — employees only see a talk after it's sent. | Small downloads, works without Wi-Fi, safety manager controls the weekly release. |
| D7 | Weekly assignment | ✅ Company-wide talk each week (auto rotation 1→52 **proposes**), safety manager can override **per crew** with a reason, then **sends**. | Simple default; override handles "we're on stilts this week". |
| D8 | Video scripts language | EN + ES (both) | Crews are bilingual; Canva needs both. |
| D9 | Demos | Phase demos run against a real Supabase project + Vercel preview. **I need you to create the free Supabase + Vercel accounts** (README walks you through it) and give me the project URL + keys via the secure credential form. Until then: local demo + screenshots. | No way to show a real working demo without a database. |
| D10 | Timezone | All "working day" math in `America/Los_Angeles`. | Avoids UTC midnight bugs (a Friday 5 pm talk showing as Saturday). |

---

## 2. Compliance notes (be skeptical — verify with your safety consultant)

| Item | What the app does | Confidence |
|------|-------------------|------------|
| 1509(e): toolbox meetings by supervisors at least every 10 working days | Dashboard counts working days since last **foreman-led** meeting per crew; red when >10, amber at 8–10 | High on the rule text |
| "Working days" definition | Mon–Fri minus admin holiday list (as you specified). **Note:** an inspector may read "working days" as *days the crew actually worked* (Saturdays count, rain-outs don't). Phase 4 adds optional per-crew "worked Saturday" / "no work" overrides. | REVIEW |
| Training records: names, date, topic, trainer | Every signature + PDF sign-in sheet captures these | High |
| Retention | Append-only, never deleted. T8 3203(b)(2) retention period → **REVIEW** (believed 1 year min) | REVIEW |
| E-signatures accepted as proof | Signature image + timestamp + device + GPS + SHA-256 hash of image. Acceptability to Cal/OSHA → **REVIEW** with consultant | REVIEW |
| Talk citations | Every citation verified at content time; anything uncertain is written as `"REVIEW"` — never guessed | Rule |

---

## 3. Architecture

```
Phone / Tablet (PWA)                         Vercel (Next.js App Router)          Supabase
┌──────────────────────────┐   HTTPS        ┌──────────────────────────┐       ┌──────────────────┐
│ UI (Tailwind, EN/ES)     │ ─────────────▶ │ Server components (read) │ ────▶ │ Postgres + RLS   │
│ Service worker (Serwist) │                │ Route handlers:          │       │ Auth (sessions)  │
│  - caches app shell      │                │  /api/auth/pin-login     │       │ Storage:         │
│  - caches talks JSON     │                │  /api/sync (batch upload)│       │  signatures/     │
│ IndexedDB (Dexie)        │                │  /api/reports/*.pdf|csv  │       │  videos/         │
│  - outbox queue          │ ◀── sync ────▶ │  /api/cron/weekly        │       │  hazard-photos/  │
│  - cached talks          │                │  (rotation + Drive push) │       └──────────────────┘
└──────────────────────────┘                └──────────────────────────┘ ──▶ Google Drive (service acct)
```

| Piece | Choice | Reason |
|-------|--------|--------|
| PWA / offline | Serwist (Workbox for Next.js App Router) | Maintained successor of next-pwa |
| Offline storage | IndexedDB via Dexie | Reliable on iOS + Android; survives reloads |
| Sync | On app open + `online` event + every 60 s while pending | iOS Safari has **no Background Sync API** — can't rely on it |
| Signature pad | `signature_pad` (canvas) → PNG | Works with fingers/gloves, tiny |
| i18n | Simple typed dictionary (`en.ts`, `es.ts`) + talk content in JSON | No heavy library; choice saved in `localStorage` + profile |
| PDFs | `pdf-lib` on server | Embeds signature PNGs; works on Vercel serverless |
| Tests | Vitest (unit) + PGlite (real Postgres in WASM, no Docker) for DB triggers/RLS + Playwright (e2e) | Can test immutability + RLS without a server |
| Cron | Vercel Cron (Mon 5:00 am PT) | Weekly rotation + Drive upload |

**iOS risk to know:** Safari can clear storage of PWAs not used for ~7 days if not installed to Home Screen. Mitigation: app nags to "Add to Home Screen", syncs immediately when online, and shows a big **"3 signatures not uploaded"** banner so nothing sits on the device.

---

## 4. Data model

Single company (no multi-tenant). All IDs = UUID. Timestamps = `timestamptz`.

### 4.1 Tables

**company_settings** (1 row)
| column | type | notes |
|---|---|---|
| id | int PK = 1 | singleton |
| company_name | text | short name ("B12 Drywall") |
| legal_name | text | printed on PDFs ("B12 Drywall, Inc."), migration 0005 |
| address_line | text | printed in PDF footer, migration 0005 |
| timezone | text | default `America/Los_Angeles` |
| logo_path | text | storage path |
| rotation_start_week | date | Monday that maps to talk #1 |
| crew_pin_required | bool | D5 toggle, default false |
| overdue_amber_days / overdue_red_days | int | default 8 / 10 (red = **>10**) |
| drive_folder_id | text | Google Drive target folder |

**holidays**
| column | type | notes |
|---|---|---|
| date | date PK | |
| name_en / name_es | text | |

**profiles** (one per person; `id` = `auth.users.id`)
| column | type | notes |
|---|---|---|
| id | uuid PK FK auth.users | |
| full_name | text | |
| phone | text unique | E.164 `+15595551234` |
| role | enum `employee`/`foreman`/`admin` | |
| crew_id | uuid FK crews null | current crew |
| preferred_language | enum `en`/`es` | |
| employee_number | text null | |
| active | bool | deactivate, never delete |
| created_at | timestamptz | |

**auth_pins** (private — no RLS select for anyone; server role only)
| column | type | notes |
|---|---|---|
| profile_id | uuid PK | |
| pin_hash | text | bcrypt |
| failed_attempts | int | reset on success |
| locked_until | timestamptz null | 5 fails → +15 min |
| must_change | bool | admin-set temp PIN |

**crews**
| column | type | notes |
|---|---|---|
| id | uuid PK | |
| name | text | "Crew A – Framing" |
| foreman_id | uuid FK profiles | |
| default_jobsite_id | uuid FK jobsites null | |
| active | bool | |

**jobsites**
| column | type | notes |
|---|---|---|
| id | uuid PK | |
| name, address | text | |
| lat, lng | numeric null | for "you are ~X mi from site" check |
| active | bool | |

**talks** (stable identity of a topic)
| column | type | notes |
|---|---|---|
| id | uuid PK | |
| number | int unique 1–52 | rotation order |
| slug | text unique | `ladder-safe-use` |
| category | text | PPE, Falls, Health, … |
| current_version_id | uuid FK talk_versions | |
| active | bool | |

**talk_versions** (immutable — editing a talk = new version)
| column | type | notes |
|---|---|---|
| id | uuid PK | |
| talk_id | uuid FK | |
| version | int | unique (talk_id, version) |
| cal_osha_refs | text[] | e.g. `{"T8 CCR 3276"}` or `{"REVIEW"}` |
| content | jsonb | `{ en: TalkContent, es: TalkContent }` (shape below) |
| quiz_key | jsonb | `[2,0,1]` correct option index per question (same for EN/ES) |
| review_flags | text[] | open "REVIEW" items |
| published_at | timestamptz | |
| created_by | uuid | |

`TalkContent` = `{ title, script (~280 words), key_points[5], quiz[3]{ question, options[3] }, video_url }` — 3 options per question = bigger buttons, easier with gloves.

**talk_assignments** (rotation + overrides, append-only)
| column | type | notes |
|---|---|---|
| id | uuid PK | |
| week_start | date | Monday |
| crew_id | uuid null | null = company-wide |
| talk_id | uuid FK | |
| source | enum `auto`/`override` | |
| reason | text null | required for override |
| created_by | uuid null | null = cron |
| created_at | timestamptz | |
| | | Effective talk = latest override for crew, else latest company-wide row |

**weekly_releases** (Safety Manager "Send this week's talk"; append-only)
| column | type | notes |
|---|---|---|
| id | uuid PK | |
| week_start | date unique | Monday |
| sent_by | uuid FK profiles | admin/safety manager |
| sent_at | timestamptz | |
| note_en / note_es | text null | optional message to crews |
| | | Employees see a week's talk only if a release row exists for that week (enforced in RLS on talk_assignments) |

**meetings** (foreman-led toolbox meeting — this is what resets the 1509(e) clock; append-only)
| column | type | notes |
|---|---|---|
| id | uuid PK | **generated on device** (idempotent offline sync) |
| talk_version_id | uuid FK | |
| crew_id | uuid FK | |
| jobsite_id | uuid FK | |
| foreman_id | uuid FK profiles | |
| language | enum | language presented |
| started_at, ended_at | timestamptz | device clock |
| received_at | timestamptz default now() | server clock |
| gps_lat, gps_lng, gps_accuracy_m | numeric null | |
| device_info | jsonb | UA, device id, app version |
| discussion_notes | text null | "hazard on site today" answer |
| corrects_meeting_id, correction_note | uuid / text null | corrections only |

**signatures** (the core record; append-only)
| column | type | notes |
|---|---|---|
| id | uuid PK | generated on device |
| mode | enum `individual`/`crew` | |
| meeting_id | uuid FK null | set when mode = crew |
| employee_id | uuid FK profiles null | null only for guests |
| guest_name | text null | not-in-system attendee |
| is_guest | bool generated | `employee_id is null` → flagged on dashboard |
| talk_version_id | uuid FK | talk id + version |
| jobsite_id | uuid FK null | |
| foreman_id | uuid FK null | |
| crew_id | uuid FK null | crew at time of signing (history-safe) |
| language | enum `en`/`es` | |
| quiz_answers | jsonb | `[2,0,1]` |
| quiz_score | smallint | **computed by DB trigger** from `quiz_key`, not trusted from client |
| quiz_attempts | smallint | retries before passing |
| signature_path | text | `signatures/{yyyy}/{mm}/{id}.png` |
| signature_sha256 | text | tamper evidence |
| signed_at | timestamptz | device clock |
| received_at | timestamptz default now() | server clock; flag if gap > 24 h |
| gps_lat, gps_lng, gps_accuracy_m | numeric null | null if denied |
| device_info | jsonb | |
| identity_method | enum `pin_session`/`crew_name_tap`/`crew_pin`/`guest` | |
| submitted_by | uuid | auth.uid() — the foreman in crew mode |
| corrects_signature_id | uuid FK null | |
| correction_note | text null | required if corrects_signature_id set |

**hazard_reports** (phase 2 stub)
| id, reporter_id, jobsite_id, note, photo_path, gps_lat/lng, status (`new`/`seen`/`closed`), created_at |

**export_log**
| id, kind (`meeting_pdf`/`weekly_csv`/`weekly_pdf`/`drive_upload`), params jsonb, file_path, status, error, created_by, created_at |

### 4.2 Relationships

```
crews 1─* profiles          crews *─1 jobsites (default)
crews 1─* meetings *─1 jobsites
meetings 1─* signatures *─1 profiles (null for guests)
talks 1─* talk_versions 1─* signatures / meetings
talks 1─* talk_assignments
signatures 0..1─1 signatures (corrects_signature_id)
```

### 4.3 Immutability (append-only) — enforced 3 ways

1. **RLS:** no UPDATE / DELETE policies on `signatures`, `meetings`, `talk_versions`, `talk_assignments`.
2. **Trigger:** `BEFORE UPDATE OR DELETE` → `RAISE EXCEPTION 'append-only'`. Fires even for the service role (RLS doesn't).
3. **Grants:** `REVOKE UPDATE, DELETE` from `authenticated`, `anon`.
4. **Storage:** `signatures` bucket — insert only, no update/delete policy; SHA-256 stored in the row.

Correction = new row with `corrects_signature_id` + `correction_note` (trigger requires the note). Reports show the latest correction and mark the original "corrected".

### 4.4 Quiz gating — enforced client AND server

- Client: Sign button disabled until 3/3; wrong answers show the right one, retry allowed.
- Server: `BEFORE INSERT` trigger recalculates `quiz_score` from `talk_versions.quiz_key`. Rejects `individual` signatures with score < 3. `crew` signatures carry no quiz (D4) — `quiz_answers`/`quiz_score` must be null.

### 4.5 RLS matrix

| Table | Employee | Foreman | Admin |
|---|---|---|---|
| profiles | own row (read); update own `preferred_language` only | read members of crews they lead | all |
| auth_pins | none | none | none (server route only) |
| crews | read own crew | read crews they lead | all |
| jobsites | read active (names/addresses only) | read active | all |
| talks / talk_versions | read active | read active | all + insert versions |
| talk_assignments | read | read | read + insert |
| meetings | read meetings they signed in | insert (own `foreman_id`), read own crews' | all |
| signatures | insert own (`employee_id = auth.uid()`, mode individual); read own | insert for crews they lead (crew mode, incl. guests); read own crews' | read all, insert corrections |
| hazard_reports | insert + read own | insert + read own crews' | all |
| holidays / company_settings | read | read | all |
| storage `signatures/` | insert own; read own | insert/read own crews' | read all |

Helper SQL functions (SECURITY DEFINER, stable): `auth_role()`, `is_foreman_of(crew_id)`, `my_crew_ids()`.

### 4.6 Working-day logic (single source: `lib/workdays.ts`, unit-tested)

```
workingDaysSince(lastMeetingDate, today, holidays, tz):
  count days d where lastMeetingDate < d <= today
    and weekday(d) in Mon..Fri and d not in holidays
  never met → "Never" (red)
status: >10 red · 8–10 amber · else green
```
Examples (tested): talk Fri → next Mon = 1; talk Mon → Mon two weeks later = 10 (amber, due today); one more working day = 11 (red); a holiday inside the range is skipped; talk at 11:30 pm PT Friday counts as Friday, not Saturday UTC.

---

## 5. Screens + flows

**Design rules:** min 64 px tap targets, 20 px base text, high-contrast "sunlight" theme (black on white, safety-yellow accents), max 2 actions per screen, EN/ES toggle on every screen, offline + pending-upload badge always visible. Target < 150 KB JS on first load.

| Role | Screen | Flow |
|---|---|---|
| All | Login | Phone keypad → 4-digit PIN keypad → home. Language toggle on login page. |
| Employee | Home | "This week's talk" card (only after Safety Manager sends it) + "Download video" button w/ size + history list (✔ signed / ● due) |
| Employee | Talk | Video **or** Read script → Key points (5) → Quiz (3/3, retry) → Signature pad → Confirmation (green screen + time + "saved offline / uploaded") |
| Foreman | Crew Sign Mode | Pick talk (defaults to this week) + jobsite → present to crew (video/script/key points, big text) → "What's one hazard today?" note → roster: tap name → sign → next (no quiz, D4). "+ Add person not listed" (name only, flagged). → Finish → meeting summary. Works fully offline. |
| Admin | Dashboard | Crew cards: days since last meeting (color), % signed this week; overdue employees list; quiz pass rate (first-try %); guest-signature count |
| Admin | Weekly Send | Mon cron proposes next talk → Safety Manager reviews/overrides per crew → **"Send this week's talk"** → copy-ready WhatsApp message (EN/ES) with app link |
| Admin | Manage | Employees (add, reset PIN, deactivate), crews, jobsites, holidays |
| Admin | Reports | Per-meeting PDF sign-in sheet, weekly CSV + PDF, "Send to Google Drive" |
| All | Hazard report (stub) | Photo + note + location → admin inbox |

---

## 6. Offline sync design

```
Sign on device → write to IndexedDB outbox {id(uuid), type, payload, signaturePng, status:'pending'}
              → UI shows "Saved on this device"
Online trigger → POST /api/sync (batch ≤ 20)
   server: upload PNG to Storage (path = id) → insert row (ON CONFLICT (id) DO NOTHING)
   reply: per-item {id, status: ok | duplicate | rejected(reason)}
ok/duplicate → delete from outbox  ·  rejected → keep, show red error to user/admin
```
- **Idempotent:** device-made UUID means retrying never creates a duplicate.
- Meeting + all its signatures upload in one batch (meeting first).
- Crew mode offline needs the roster cached: foreman device caches crew roster + this week's talk at login.
- Session expiry offline: signatures queued under foreman's session; if token expired, user re-logs in, queue keeps waiting.

---

## 7. Content plan (Phase 1)

| Output | Count | Format |
|---|---|---|
| `/content/talks/NN-slug.json` | 52 files, EN + ES in each | schema validated by `zod` in CI |
| `/content/video-scripts/NN-slug.md` | 52 files, EN + ES | Scene table: time · voiceover · on-screen text · b-roll idea (Canva-ready) |
| `/content/REVIEW.md` | 1 | Auto-generated list of every "REVIEW" flag for your safety consultant |

Rules: 6th-grade reading level (Flesch-Kincaid check script), ~280 words (±30), spoken tone, drywall/framing jobsite examples, ends with *"What's one hazard on our site today related to this?"* / *"¿Qué peligro hay hoy en nuestra obra relacionado con esto?"*. Spanish written natively (Mexican construction Spanish: "obra", "andamio", "tablaroca", "casco"), not translated word-for-word. Citations: only ones I can verify; otherwise `"REVIEW"`.

Volume heads-up: ~52 × 2 langs × (script + points + quiz + video script) ≈ 70k words. I'll generate in batches and run automated checks (word count, reading level, schema, closing line) — **you or a bilingual safety person still need to read them before rollout.**

---

## 8. Seed data (testing only)

| Type | Records |
|---|---|
| Jobsites | "Fresno Medical Office – TI" · "Clovis Elementary – Modernization" |
| Crews | Crew A (Framing) → Jobsite 1 · Crew B (Board & Tape) → Jobsite 2 |
| Foreman | 1 (leads both crews) — phone `(559) 555-0101`, PIN `1111` |
| Admin | 1 — phone `(559) 555-0100`, PIN `0000` |
| Employees | 6 (3 per crew, mix EN/ES preference), PINs `2001`–`2006` |
| History | ~3 weeks of meetings/signatures: Crew A green, Crew B red (2 crews can't show all 3 colours at once; amber is covered by unit tests) |
| Holidays | Common construction set Dec 2026–Dec 2027 (New Year, Memorial, July 4 obs., Labor, Thanksgiving + Fri, Christmas). **Replace with your real list.** |

All seed phones use the reserved `555-0100` range. Seed script refuses to run on production unless `--force`.

---

## 9. Repo structure

```
b12-safety/
  app/                     # Next.js App Router
    (auth)/login/
    (employee)/home/  talk/[id]/
    (foreman)/crew-mode/
    (admin)/dashboard/  manage/  reports/
    api/auth/pin-login/  api/sync/  api/reports/  api/cron/weekly/
  components/              # BigButton, SignaturePad, QuizCard, LangToggle, SyncBadge
  lib/                     # workdays.ts, quiz.ts, rotation.ts, sync/outbox.ts, i18n/, supabase/
  content/talks/  content/video-scripts/
  supabase/migrations/     # SQL: tables, triggers, RLS, storage policies
  supabase/seed/
  scripts/                 # load-content.ts, check-content.ts, seed.ts
  tests/unit/  tests/db/ (PGlite)  tests/e2e/ (Playwright)
  README.md                # plain-English Supabase + Vercel setup
```

---

## 10. Phases, demos, done-criteria

| Phase | Build | Demo you'll see | Done when |
|---|---|---|---|
| **1. Data model + content** | Migrations, RLS, triggers, seed, 52 talks + 52 video scripts, content checker, README draft | SQL loaded into Supabase; content browser page (read-only list of 52 talks EN/ES); REVIEW.md list | DB tests pass: immutability, quiz-gate trigger, RLS per role. Content checker green. |
| **2. Employee flow** | PIN login + lockout, home, talk flow, signature, offline outbox + sync, EN/ES, PWA install | On a phone: log in as employee → watch/read → quiz → sign → turn on airplane mode → sign another → reconnect → watch it sync | Unit: quiz gating, offline sync. E2E: full flow + offline path. Lighthouse PWA pass. |
| **3. Crew Sign Mode** | Foreman flow, roster, guests, meeting record, offline | On a tablet: run a meeting for Crew A with 3 workers + 1 guest, all offline, then sync | E2E: crew flow offline; guest flagged; RLS: foreman can't see Crew they don't lead (if reassigned) |
| **4. Dashboard + admin** | Compliance cards, overdue list, pass rates, manage screens, rotation + override, holidays | Admin sees seeded red/amber/green crews; override next week's talk | Unit: working days (incl. holidays, TZ edge), rotation |
| **5. Reports** | Meeting PDF, weekly CSV + PDF, Drive upload hook, hazard stub | Download a real sign-in sheet PDF with signatures; weekly CSV opens in Excel/Sheets; push to a Drive folder | PDF matches sign-in sheet fields; CSV columns stable |

Each phase = its own commit(s) on branch `claude/b12-safety-plan-model-0wpdqj`, pushed, with a short demo note + screenshots.

---

## 11. What I need from you

1. ✅ / ✏️ on decisions **D1–D10** (table at top).
2. ✅ Company legal name + logo: **B12 Drywall, Inc.**, from the official letterhead. See [`BRAND.md`](BRAND.md).
3. Holiday list you actually observe.
4. Before Phase 2 demo: Supabase + Vercel accounts (free tier OK). For Drive (Phase 5): a Google service account or OK to set one up.
5. Who reviews the Spanish + citations before rollout (name/role only).
