# RONIN JIU JITSU — SYSTEMS MAP
Audit of Google Drive · Dec 4, 2026 · ~40 Ronin files reviewed

---

## 1. Systems Inventory

| # | System | Status | Owner | Source file (latest) | Gap |
|---|--------|--------|-------|----------------------|-----|
| 1 | Class schedule | ⚠️ Conflicting | Mario | `Schedule_RONIN_JIUJITSU_ACADEMY.docx.pdf` (Oct 26) | Info General (Feb) still shows old schedule + Minis 4–5 + Fri open mat |
| 2 | Pricing / tuition | ✅ Working | Mario | Schedule PDF + `PRICE SHEET` | Minis $500 not on new schedule — still offered? |
| 3 | Academy rules (EN/ES) | ✅ Working | Mario | `RONIN JIU JITSU ACADEMY RULES` | None |
| 4 | Coach rules | ⚠️ Conduct only | Mario | `RONIN JIU JITSU COACHES RULES` (EN/ES) | No teaching standard, no KPIs, no levels |
| 5 | **Coach development** | 🆕 Built today | Mario | `ronin/coach/` | Was missing completely |
| 6 | Curriculum — Adults Gi | ✅ Working | Mario | `Ronin_12-Month_Gi_Curriculum_Map` | 6 duplicate copies |
| 7 | Curriculum — Kids Gi | ✅ Working | Mario | `Ronin_KIDS_12-Month_Gi_Curriculum_Map` | Starts kids at DLR (needs on-ramp for new kids) |
| 8 | Curriculum — No-Gi | ⚠️ Partial | Mario | 16-Week No-Gi (completed per notes) | Not in `10 Curriculums` folder |
| 9 | Class plans (per week) | ⚠️ 2 of 12 months | Mario | `closed-guard-gi-ronin.pdf`, DLR kids PDFs | Months 2–12 not written |
| 10 | Class planner sheet | ❌ Stale | — | `Class planner` (2023) | Replace with plan PDFs + Class Log |
| 11 | Promotions | ⚠️ Tracker only | Mario | `Promotions May 23 2026` | No written stripe/belt criteria |
| 12 | Attendance / at-risk | ❌ Missing | — | — | Nobody flags students who stop coming |
| 13 | Trial class → member | ❌ Missing | — | — | Free trial offered, no follow-up script |
| 14 | Cash / caja | ✅ Working | Keily + Ashlee audit | `Ronin Caja.xlsx` | — |
| 15 | Weekly finance huddle | ✅ Working | Mario + Keily | `Manual - Junta semanal` | — |
| 16 | Monthly results report | ✅ Working | Julio | `Ronin_Mayo_2026.pdf` | Add coach KPIs to it |
| 17 | Tuition reminders (WhatsApp) | ✅ Working | Keily | `Manual - Mensajes Whatsapp Ronin` | EN only — add ES |
| 18 | Events (Rumble, camp) | ✅ Ad-hoc | Mario/Nathalie | `RONIN_RUMBLE_*` | No yearly event calendar file |
| 19 | Merch | ✅ Working | Keily | Price sheet + mockups | — |

**Score: 9 working · 6 partial · 4 missing (1 now built)**

---

## 2. The Numbers That Matter (from Julio's reports)

| Month | Students | New | Net margin |
|-------|---------:|----:|-----------:|
| Jan 26 | 55 | 8 | 49% |
| Feb 26 | 56 | 1 | 56% |
| Mar 26 | 53 | 4 | 47% |
| Apr 26 | 60 | 6 | 46% |
| May 26 | 56 | 5 | 37% |

- **24 new students in 5 months → only +1 net student.** ~5 people/mo walk in, ~5/mo walk out.
- That's a **retention problem, not a lead problem.** The coach is the #1 retention lever → that's why the coach system comes first.
- 1 student = $1,000/mo. Keeping 3 more per month = **+$36,000 MXN/yr** recurring.

---

## 3. Conflicts to Fix (decide once)

| Issue | Where | Recommendation |
|-------|-------|----------------|
| Class time blocks differ | Map: 10/24/12/11/3 · Plans: 10/20/15/12/3 | **Use 10/20/15/12/3** (more reps, matches written plans) |
| Kids age bands differ | Info: Minis 4–5, Kids 6–12 · Schedule: Kids 5–8 / 9–12 | Pick one, update Info General |
| Minis program | On Info General, not on current schedule | Confirm active or remove |
| Friday | Info: Adults Open Mat · Schedule: Boxing | Update Info General (it's what leads read) |

---

## 4. Proposed Drive Structure

```
RONIN/
├── 01_Operations      → schedule, prices, academy rules, info general
├── 02_Coaching        → coach standard, scorecard, onboarding, coach rules
├── 03_Curriculum      → 12-month maps + monthly class plans
├── 04_Students        → promotions, weights, attendance/class log
├── 05_Finance         → caja, junta semanal, monthly results
├── 06_Marketing       → Rumble, merch, WhatsApp scripts, flyers
└── 99_Archive         → every "OLD", "(1)", "dup", "Copy of"
```

Claude's Drive access can't move most of these files (Drive permission). **Move takes ~15 min by hand.**

### Duplicates → move to `99_Archive`

| File | Copies | Keep |
|------|-------:|------|
| 12-Month Gi Curriculum Map (pdf/docx) | 6 | 1 docx + 1 pdf in `03_Curriculum` |
| Schedule RONIN JIUJITSU ACADEMY | 7 | Oct 26 PDF + its docx |
| Ronin Jiu Jitsu Info General | 3 | Feb 15 docx (after update) |
| 16 Week Kids Curriculum (v1, copy, v2…) | 5 | v2 |
| 16 Week Gi Curriculum (v1, v2, gsheet, 14-wk) | 4 | v2 |
| Academy Rules (Copy of, Spanish Copy…) | 5 | 1 EN + 1 ES |
| DLR Juniors / Octopus Leg PDFs (_1, _2) | 4 | 1 each |
| `OLD!!! Schedule…` | 1 | Archive |

---

## 5. Next Systems to Build (priority order)

1. ✅ **Coach system** — done (`ronin/coach/`)
2. **At-risk student alert** — Class Log tab already in scorecard; any student absent 10 days → coach sends WhatsApp (script in Coach Standard)
3. **Trial class → member script** — 3 touches: day 0, day 2, day 7
4. **Promotion criteria** — stripes by attendance + skill checklist per month's position
5. **Class plans months 2–12** — same format as Closed Guard PDF
