# B12 Safety: security notes

Review done Dec 2026 (before rollout). Every fix has a test. Migration: `supabase/migrations/0007_hardening.sql`.

## Fixed

| # | Risk | Fix | Test |
|---|---|---|---|
| 1 | **HIGH** Many PIN guesses sent at once got past the 5-try lockout (old code let 20 of 30 through) | Each try is counted in one locked DB step (`pin_attempt`) **before** the PIN is checked | `security.e2e.ts` (30 at once → max 4 "wrong", rest "locked"); `hardening.test.ts` |
| 2 | **HIGH** Someone could pre-register a worker's login (public sign-up) and keep a password for it | Public sign-up off (README step 1.7, local stack too). When adding a person, a login with no profile is deleted and made fresh | `admin.e2e.ts` (pre-registered password stops working), `security.e2e.ts` (sign-up refused) |
| 3 | **MED** Deactivated or demoted people kept some access straight through the database | Database checks "active" + role everywhere. Deactivate also blocks the login itself. Demote to worker removes them as crew foreman. Can't change your own role | `hardening.test.ts`, `admin.e2e.ts` |
| 4 | **MED** Writing a signature straight to the database (skipping the app) skipped image checks | Database now requires: image stored by the server at its own path, image not reused, signed in the last 30 days, worker on that crew, no crew PIN. Individual sign-offs always take crew/foreman/jobsite from the person's profile | `hardening.test.ts`, `security.e2e.ts` |
| 5 | **LOW** Rejected uploads left orphan image files | File deleted when its row is refused | `api.e2e.ts` (failed quiz leaves no file) |
| 6 | **LOW** `/setup` stayed usable while `SETUP_TOKEN` was set | "First Safety Manager" closes once a real one exists; demo data refused once real people exist | `setup-guard.test.ts` |
| 8 | **LOW** Phone change could leave login and profile out of step | Profile saved first, login email second, undone if it fails | — |

## Known limits (by design)

| Item | Why it's OK / what to do |
|---|---|
| Quiz answer key is on the phone | Needed to grade the quiz with no signal. The **database** re-grades every sign-off, so a wrong answer can't be saved. A worker who digs into the app could see answers: the quiz is a comprehension check, not an exam. |
| Phone offline for **30+ days** → its signatures are refused | Stops back-dated records. 1509(e) needs a meeting every 10 working days anyway. |
| Optional crew PIN (D5) not built | Refused by the database until it's built. |
| `SETUP_TOKEN` | Delete it after setup (README step 3.6). |
| Service-role key | Only on the server (Vercel). Never put it in the app or WhatsApp. |
