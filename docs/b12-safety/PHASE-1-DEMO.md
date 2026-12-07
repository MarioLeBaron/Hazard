# Phase 1 demo — Data model + content ✅

| Item | Status | Proof |
|---|---|---|
| Database schema (14 tables) | ✅ | `b12-safety/supabase/migrations/0001_schema.sql` |
| Append-only records (signatures, meetings, talk versions, assignments, weekly releases) | ✅ | Triggers block UPDATE/DELETE/TRUNCATE, **even for the service role** |
| Quiz gate (3/3) scored by the DB, not the phone | ✅ | `signatures_before_insert` trigger. Crew mode = no quiz (D4) |
| RLS: employee = own, foreman = their crews, admin = all | ✅ | `0003_rls.sql` |
| Weekly send: employees only see a talk after Safety Manager sends it (D6/D7) | ✅ | `weekly_releases` + RLS |
| One video file per talk per language (D6) | ✅ | Storage path `videos/NN-slug/en.mp4` · `es.mp4` |
| 52 talks EN + ES | ✅ | `b12-safety/content/talks/` — all pass `npm run content:check` |
| 52 Canva video scripts EN + ES | ✅ | `b12-safety/content/video-scripts/` |
| REVIEW list for safety consultant | ✅ | `b12-safety/content/REVIEW.md` — **38 / 52 talks have items to confirm** |
| Seed: 2 jobsites, 2 crews, 6 employees, 1 foreman, 1 admin, 3 weeks history | ✅ | `lib/seed/demo-data.ts` (loads via `/setup` page) |
| README for Supabase + Vercel | ✅ | `b12-safety/README.md` |
| Talk library preview (phone) | ✅ | screenshots below |

## Tests — 57 passing

| Suite | Tests | What it proves |
|---|---|---|
| `tests/db/immutability` | 10 | Can't edit/delete records; corrections = new row + note + same person; server clock; duplicate sync = no-op |
| `tests/db/quiz-gate` | 5 | 2/3 rejected, 3/3 accepted, score computed server-side, crew mode no quiz, guests flagged |
| `tests/db/rls` | 11 | Role isolation, PIN hashes unreadable, foreman can't touch other crews, unsent weeks hidden, per-crew override |
| `tests/unit/workdays` | 22 | 1509(e) working-day math: holidays, weekends, 10 = amber / 11 = red, Pacific time edges, DST |
| `tests/unit/content` + `phone` | 9 | 52 talks valid, unique, video paths, phone/PIN parsing |

Tested the tests: switching off RLS / the quiz check on purpose makes 6 tests fail as expected.

## Screenshots (iPhone 13)

| Library | Talk (ES) | Review notes |
|---|---|---|
| ![](screenshots/p1-library-en.png) | ![](screenshots/p1-talk-es.png) | ![](screenshots/p1-quiz-review-es.png) |

## Not yet tested against a live Supabase project
DB logic is tested on real Postgres (PGlite) with Supabase auth/storage stubs. The seed script and `/setup` page need a real project (README Steps 1–3) — first thing to verify once accounts exist.
