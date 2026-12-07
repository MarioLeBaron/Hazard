# B12 Safety: overnight summary / Resumen de la noche

**Branch:** `claude/b12-safety-plan-model-0wpdqj` (all pushed, no PR opened)

## Status / Estado

| Phase / Fase | Status | Demo |
|---|---|---|
| 1. Data + 52 talks | ✅ (before tonight) | [PHASE-1-DEMO](PHASE-1-DEMO.md) |
| 2. Worker flow (PIN, talk → quiz → sign, offline) | ✅ | [PHASE-2-DEMO](PHASE-2-DEMO.md) |
| 3. Crew Sign Mode (foreman tablet, offline) | ✅ | [PHASE-3-DEMO](PHASE-3-DEMO.md) |
| 4. Dashboard + admin (weekly send, WhatsApp, people, calendar) | ✅ | [PHASE-4-DEMO](PHASE-4-DEMO.md) |
| 5. Reports (PDF/CSV), Google Drive, Monday job, hazard stub | ✅ | [PHASE-5-DEMO](PHASE-5-DEMO.md) |

## Tested / Probado

| What | Result |
|---|---|
| Unit + database tests | **153 pass** |
| End-to-end (real browser + local Supabase) | **38 pass** |
| Sabotage checks (I broke code on purpose) | caught each time (phases 3, 4, 5 + security) |
| Page weight | login 149 KB · worker 220 KB (cached offline) · admin 146 KB |

## Security review / Revisión de seguridad

Ran a full review, fixed everything found. Details: [SECURITY.md](SECURITY.md)

| Level | Found → fixed |
|---|---|
| HIGH | 30 PIN guesses at once got 20 through the lockout → now max 4 |
| HIGH | Stranger could pre-register a worker's login → sign-up off + fresh login on add |
| MED | Deactivated/demoted people kept some DB access → cut everywhere + login blocked |
| MED | Signatures written straight to the DB skipped checks → DB enforces them now |
| LOW ×3 | Orphan files, `/setup` left open, phone-change ordering → fixed |

## Needs you / Necesito de ti

| # | Item | Why |
|---|---|---|
| 1 | Create **Supabase** + **Vercel** accounts (README steps 1–3) | Can't deploy without your accounts |
| 1b | In Supabase: turn **off** "Allow new users to sign up" (README step 1.7) | Security fix #2 needs it |
| 2 | Pick **Google account type** for Drive: Workspace (Shared drive) or not | Google blocks service accounts from normal "My Drive" folders |
| 3 | Safety consultant clears **content/REVIEW.md** (33 items) + e-signature + retention questions | Never guessed citations |
| 4 | Upload the 104 videos (52 × EN/ES) when ready | App shows "video not uploaded yet" until then |
| 5 | Check **holiday list** (Calendar) | Seeded with common dates |

## Decisions I made overnight / Decisiones que tomé

Full list in each demo file (P3-1…P5-6). Most important:

| Decision | Change it? |
|---|---|
| Crew meeting stays on the tablet until **Finish** (survives refresh/dead signal) | — |
| Foreman can run the meeting before you "send" the week (warning shown) | yes/no |
| Crew exceptions: worked Saturday counts, rain-out doesn't (inspector-friendly) | — |
| New PINs shown **once** on screen, given in person (no SMS cost) | yes/no |
| Monday job fills in the rotation talk but **never sends** it: you still send | — |
| Optional crew PIN in Crew Sign Mode (D5): **not built** (default off) | say if wanted |

## Try it locally / Probarlo

```bash
cd b12-safety && npm install && npm run local:up && npm run content:load && npm run seed:demo && npm run build && npm start
```
Login: Safety Manager (559) 555-0100 / 0000 · Foreman 555-0101 / 1111 · Worker 555-0111 / 2001
