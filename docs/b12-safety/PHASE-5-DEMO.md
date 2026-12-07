# Phase 5 demo: reports, Google Drive, weekly job, hazard reports

**Status:** built and tested against the local Supabase stack. Google Drive upload is built and unit-tested against a fake Google. It has **not** been tried against real Google: no account here, and the network blocks Google.

## What's new

| Feature | Who | Where | Screenshot / sample |
|---|---|---|---|
| **PDF sign-in sheet per crew meeting**: B12 letterhead, talk EN+ES, crew, jobsite, foreman, start–end time, hazards discussed, GPS, each signature image, guests flagged | Admin + that crew's foreman | Reports → 📄 next to each meeting | `samples/meeting-sign-in-sheet-DEMO.pdf` |
| **Weekly PDF packet**: summary page + every crew meeting sheet + own-phone sign-offs (with quiz score + try #) | Admin | Reports → Weekly PDF packet | `samples/weekly-packet-DEMO.pdf` |
| **Weekly CSV**: one row per signature (date, time, crew, jobsite, foreman, talk, name, guest, language, quiz, GPS, record IDs, signature hash). Opens right in Excel/Sheets (Spanish accents OK) | Admin | Reports → Weekly CSV | `samples/weekly-DEMO.csv` |
| **Save to Google Drive**: saves CSV + PDF in the app's private storage, and copies them to Drive if set up. If Drive isn't set up it says why | Admin | Reports → ☁ | `p5-04-reports.png` |
| **Monday job** (Vercel Cron, ~5–6 am PT): fills in the rotation's talk if nobody picked one (**doesn't send it**), saves last week's CSV + PDF (+ Drive) | Automatic | `vercel.json`, `/api/cron/weekly` | — |
| **Hazard report (stub)**: note + optional photo + GPS → Safety Manager inbox (New → Seen → Closed, map link) | Workers (foremen via "My own weekly talk") | Home → ⚠ Report a hazard; Admin → Hazards | `p5-01…03` |
| **First Safety Manager login** without demo data | You, once | `/setup` step 2 | — |

## Rules enforced (and tested)

| Rule | Test |
|---|---|
| Meeting PDF: admin ✓, that crew's foreman ✓, other foreman → not found, worker → 403, signed out → 401 | e2e `meeting PDF` |
| Weekly CSV/PDF + Drive: admin only | e2e `weekly CSV / PDF / Drive` |
| CSV can't run formulas in Excel (names starting with `=`, `+`, `-`, `@` are made safe) | unit `reports` |
| Times print in Pacific time (a 5:30 pm sign-off isn't shown as the next day) | unit `reports` |
| Report files go in a private, admin-only storage bucket | e2e |
| Every export is logged (who, when, what) | e2e (`export_log`) |
| Monday job refuses without the secret; never sends the week by itself | e2e `weekly scheduled job` |
| Hazard: own photo folder only, images only (≤ 8 MB), note required, stub needs signal | e2e `hazard report` |
| Drive: signed token, right folder, Shared drives allowed, Google errors shown | unit `drive` (fake Google) |

**Totals now:** 142 unit/DB tests + 34 end-to-end tests. All passing. I removed the admin-only check on the weekly report on purpose: the E2E test failed, as it should.

## Decisions I made (change any)

| # | Decision | Why |
|---|---|---|
| P5-1 | **REVIEW: Google Drive needs a Shared drive** (Google Workspace). A service account can't save into a normal "My Drive" folder (Google limit) | The other route (acting as a user) needs a Workspace admin setting. Tell me which Google account you use |
| P5-2 | Files are **always** saved in the app's private storage first; Drive is a copy | The record survives if Drive breaks |
| P5-3 | Crew meeting PDF lists who **signed** (no "absent" rows) | The roster can change later; who signed is the fact |
| P5-4 | Hazard report is online-only (stub) | You said stub; the offline queue can carry it later |
| P5-5 | Monday job saves **last** week (Mon–Sun) at ~5 am PT Monday | Week is complete; matches 1509 record-keeping |
| P5-6 | Added "/setup → First Safety Manager login" | A real rollout shouldn't need the demo data |
