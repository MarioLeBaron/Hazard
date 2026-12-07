# Phase 2 demo: employee phone flow

**Status:** built and tested against a real Supabase stack (local Docker copy of Supabase: Postgres + Auth + REST + Storage). Not yet on your hosted Supabase/Vercel (needs your accounts, see README).

## What a worker does

| Step | Screen | Screenshot |
|---|---|---|
| 1 | Log in: phone number keypad → 4-digit PIN | `p2-01-login.png` |
| 2 | Home: this week's talk (only after the Safety Manager sends it), video download, history | `p2-02-home.png` |
| 3 | Read the talk (or watch the video) | `p2-03-read.png` |
| 4 | 5 key points | `p2-04-key-points.png` |
| 5 | Quiz, 3 questions × 3 big buttons | `p2-05-quiz.png` |
| 6 | Not 3/3 → right answers shown in green → try again | `p2-06-quiz-retry.png` |
| 7 | 3/3 → sign with finger | `p2-07-quiz-passed.png`, `p2-08-sign.png` |
| 8 | Done (green screen + time + "Uploaded") | `p2-09-done-uploaded.png` |
| 9 | **No signal:** app still opens, signature saved on phone, yellow "1 waiting to upload" | `p2-10`, `p2-11` (Spanish) |
| 10 | Signal back → uploads by itself → "All uploaded" | `p2-12-synced-es.png` |

Screenshots: `docs/b12-safety/screenshots/p2-*.png`

## Rules enforced (and tested)

| Rule | Where | Test |
|---|---|---|
| 5 wrong PINs → locked 15 min (right PIN doesn't unlock early) | Server login route | unit `lockout` + e2e `api` |
| Unknown phone looks the same as wrong PIN | Server | e2e `api` |
| Inactive worker can't log in | Server | e2e `api` |
| Sign button locked until 3/3 | Phone | unit `quiz` + e2e browser |
| 3/3 re-checked by the database (a hacked phone can't skip it) | DB trigger | e2e `api` "server rejects a failed quiz" |
| Signature always saved as the logged-in person | Server | e2e `api` "can't sign as someone else" |
| Signature image fingerprint (SHA-256) checked on upload | Server | e2e `api` "tampered image" |
| Retry never makes a duplicate record | Device UUID + DB primary key | unit `outbox` + e2e `api` |
| Offline: save on phone → upload when signal returns | IndexedDB outbox + service worker | unit `outbox` (8 tests) + e2e browser offline test |
| Shared phone: only the logged-in person's items upload | Outbox owner check | unit `outbox` |
| Video: one file per talk per language, only this week's kept on the phone, size shown before download, auto-download on Wi-Fi (Android) | Phone | manual (no videos uploaded yet) |

**Totals:** 90 unit/DB tests + 15 end-to-end tests (12 API, 3 real browser incl. offline). All passing.

## Decisions I made while you slept (change any)

| # | Decision | Why |
|---|---|---|
| P2-1 | Session is created server-side after the PIN check (one-time token, nothing emailed, no password stored anywhere) | Supabase has no PIN login; this keeps the PIN check fully on our server |
| P2-2 | Quiz: answer all 3, then see results. Wrong → right answers in green → retake all 3. Attempts are recorded | Matches "wrong answers show the right one, retry allowed"; first-try pass rate is useful for the dashboard |
| P2-3 | Employee home + talk run in one offline page (no page loads mid-talk) | Most reliable offline behavior on iPhone + Android |
| P2-4 | Hand-written service worker instead of the Serwist library | Serwist needs webpack; Next 16 builds with Turbopack. Ours is ~70 lines, easy to read |
| P2-5 | Tries-left count is shown on a wrong PIN | Helps workers. Trade-off: someone guessing could learn a phone is in the system. Remove if you prefer |
| P2-6 | Logging in the first time needs signal; after that the app opens offline | Unavoidable: the PIN is checked on the server (D5 reasoning) |

## Not done in Phase 2 (by design or blocked)

- Real hosted demo: needs your Supabase + Vercel accounts (README Step 1–2).
- Lighthouse "PWA" score: Lighthouse removed that category in v12. The app has a manifest, icons, service worker and works offline (tested).
- First-load JS on the login page: 146 KB (target < 150 KB).
