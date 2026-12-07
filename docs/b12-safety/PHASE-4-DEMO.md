# Phase 4 demo: Safety Manager dashboard + admin

**Status:** built and tested against the local Supabase stack. Screenshots use demo data (Laura = Safety Manager, phone `(559) 555-0100`, PIN `0000`).

## What the Safety Manager sees

| Screen | What it does | Screenshot |
|---|---|---|
| Dashboard | One card per crew: **working days since last foreman meeting**, red/amber/green, next due date, foreman, jobsite, how many workers signed this week. Overdue crews first. | `p4-01-dashboard-desktop.png`, `p4-02-dashboard-phone.png` |
| Dashboard (stats) | Last 30 days: crew meetings, crew sign-ins, own-phone sign-ins, **quiz passed on 1st try %**, guest sign-ins, open hazard reports | same |
| Dashboard (people) | Workers with no signature in over 10 working days, with a tap-to-call phone number | same |
| Weekly talk | Rotation suggests talk #N → **Use suggestion** or **Change** (reason required) → optional **different talk per crew** (reason required) → **Send this week's talk** | `p4-03-week-proposal.png`, `p4-04-week-override.png` |
| WhatsApp | After sending: copy-ready message, English then Spanish, crew exceptions + your note + app link. **Copy** or **Open WhatsApp** (pick the group) | `p4-05-week-sent-whatsapp.png` |
| People | Add a person → app makes a **4-digit PIN shown once** (no 0000/1234). Reset PIN (also clears a lockout). Deactivate/reactivate. Edit name, phone, role, crew, language | `p4-06-add-person-pin.png` |
| Crews & jobsites | Add/edit crews (foreman, usual jobsite, active) and jobsites | — |
| Calendar | Company holidays + **crew exceptions** (worked Saturday counts; rain-out doesn't) | `p4-07-calendar.png` |
| Settings | "Due soon" day, overdue day (max 10), rotation start Monday | — |
| Spanish | Every admin screen also works in Spanish | `p4-08-dashboard-es.png` |

## Rules enforced (and tested)

| Rule | Test |
|---|---|
| Only admins open /admin (workers → /home, foremen → /crew, signed out → /login) | e2e `admin access` |
| Clock = **foreman-led crew meetings only** (D3); individual sign-offs don't reset it | unit `dashboard` |
| Red when > 10 working days; holidays + crew exceptions change the count | unit `dashboard`, `rotation` |
| Leading a meeting counts for the foreman (not shown as "never signed") | unit + e2e |
| Change of talk needs a reason (checked on the server, not just the form) | e2e `weekly talk` |
| Week page shows the same talk the worker app uses (matches SQL `effective_talk`) | e2e `weekly talk` |
| A week can only be sent once (DB unique) | e2e |
| New person's PIN works; reset → old PIN fails; deactivated → can't log in | e2e `manage people` |
| Reset PIN unlocks a locked-out worker | e2e |
| Overdue limit can't be set above 10 working days | e2e `settings` |
| Rotation 1→52 wraps, DST-safe | unit `rotation` |

**Totals now:** 129 unit/DB tests + 27 end-to-end tests. All passing. I broke "deactivate" on purpose and the E2E test caught it.

## Decisions I made (change any)

| # | Decision | Why |
|---|---|---|
| P4-1 | Per-crew **crew exceptions** table (worked Saturday / rain-out) | PLAN REVIEW item: an inspector may count days the crew actually worked |
| P4-2 | Overdue limit capped at 10 working days in Settings (you can only make it stricter) | 1509(e) says at least every 10 working days |
| P4-3 | PIN shown **once** on screen; you give it in person. No SMS | No SMS account needed, no cost; PINs never sit in a text thread |
| P4-4 | Phone numbers can be edited (login moves with it); people are deactivated, never deleted | Records must keep pointing at the person |
| P4-5 | Brand-new hires show on the overdue list until they sign their first talk | New-hire training is the riskiest gap |
| P4-6 | "Send" with nothing chosen uses the rotation's suggestion automatically | One tap for the normal week |
| P4-7 | Crew PIN toggle (D5) still not in Settings | Off by default; needs signal + its own lockout. Say the word and I'll add it |
| P4-8 | WhatsApp: one message, English then Spanish; you paste it in your group | WhatsApp has no free API for groups |

## New in the database

- `crew_days` table (migration `0006_crew_days.sql`, already in `setup.sql`): admin edits, foremen read their own crews.
