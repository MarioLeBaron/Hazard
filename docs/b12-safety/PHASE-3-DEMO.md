# Phase 3 demo: Crew Sign Mode (foreman tablet)

**Status:** built and tested against the local Supabase stack. Screenshots are on a tablet-size screen in Spanish (Ramón prefers Spanish; one tap switches to English).

## What the foreman does

| Step | Screen | Screenshot |
|---|---|---|
| 1 | Log in (same phone + PIN) → lands on Crew Sign Mode | `p3-01-crew-home.png` |
| 2 | Pick crew, jobsite, talk (★ = this week's), present in EN or ES | `p3-02-setup.png` |
| 3 | Present: video (if uploaded), script in big text, 5 key points, "What's one hazard on our site today?" + notes box | `p3-03-present.png` |
| 4 | Roster: worker taps their name → signs → back to list (✓, can't sign twice) | `p3-04-roster.png`, `p3-05-sign.png` |
| 5 | "+ Add person not listed": name → sign → shown in orange as a flagged guest | `p3-06-roster-signed.png` |
| 6 | Finish → summary: signed / absent / guests, uploaded or saved on tablet | `p3-07-summary.png` |

No quiz in crew mode (D4).

## Rules enforced (and tested)

| Rule | Where | Test |
|---|---|---|
| Only foremen/admins open Crew Sign Mode | Page + API | e2e "employees can't open crew mode" |
| Foreman only sees + records meetings for crews they lead | RLS + API | e2e `api` "crew they don't lead" |
| Crew signatures copy crew/foreman/jobsite from the meeting (can't be faked) | DB trigger | Phase 1 DB tests + e2e |
| Guests stored with name only, flagged (`is_guest`) | DB | e2e crew flow |
| No quiz stored for crew signatures | DB trigger | e2e crew flow |
| Whole meeting works offline; tablet refresh mid-meeting loses nothing | Draft saved on tablet after every signature | e2e "works fully offline, survives a reload" |
| Meeting + signatures upload together, meeting first | Outbox | unit `meeting` + `outbox` |
| A signature arriving before its meeting waits (retry), never gets thrown away | Server | e2e `api` "retried, not rejected" |
| Finish needs at least 1 signature; discard only allowed before anyone signs | Tablet | manual |

**Totals now:** 94 unit/DB tests + 20 end-to-end tests. All passing. I broke the meeting upload code on purpose: 3 E2E tests failed, as they should.

## Decisions I made (change any)

| # | Decision | Why |
|---|---|---|
| P3-1 | Meeting stays as a draft on the tablet until **Finish** | The server must get the meeting before its signatures; a dead battery or refresh mid-meeting keeps every signature |
| P3-2 | Foreman can pick any talk, not just this week's; non-week talks need signal the first time | Covers "we're on stilts this week" without loading all 52 talks onto the tablet |
| P3-3 | Meeting can be run before the Safety Manager "sends" the week (shows a warning) | A foreman shouldn't be blocked from holding the 1509(e) meeting |
| P3-4 | Optional crew PIN (D5 admin toggle) is **not wired yet** | Default is off; needs signal + a lockout of its own. Easy to add if you want it |
| P3-5 | Same login for everyone; foremen land on Crew Sign Mode and have a "My own weekly talk" button | One app, one login screen |
