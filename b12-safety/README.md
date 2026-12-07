# B12 Safety

Phone-first toolbox-talk app for California construction crews. Workers review the weekly talk, pass a short quiz and sign on their phone. Foremen run **Crew Sign Mode** on a tablet. Supports Cal/OSHA T8 CCR 1509(e). **It supplements foreman-led toolbox meetings. It does not replace them.**

- Plan + data model: [`../docs/b12-safety/PLAN.md`](../docs/b12-safety/PLAN.md)
- Talk content: `content/talks/` (52 talks, EN + ES) · Video scripts: `content/video-scripts/`
- Brand (logo, colors, legal name **B12 Drywall, Inc.**): [`../docs/b12-safety/BRAND.md`](../docs/b12-safety/BRAND.md) · values in `lib/brand.ts`
- **Before rollout:** a qualified safety person must clear every item in [`content/REVIEW.md`](content/REVIEW.md)

---

## Setup (no coding needed) · ~30 minutes

You need: a GitHub login (you already have one) and an email address. Both services have free plans.

### Step 1 — Create the database (Supabase)

1. Go to **supabase.com** → **Start your project** → sign in with GitHub.
2. Click **New project**.
   - Name: `b12-safety`
   - Database password: click **Generate**, then save it in your password manager.
   - Region: **West US (North California)**
   - Click **Create new project**. Wait ~2 minutes.
3. In the left menu click **SQL Editor** → **New query**.
4. Open this file on GitHub: `b12-safety/supabase/setup.sql` → click **Raw** → select all → copy.
5. Paste into the Supabase SQL Editor → click **Run**. You should see **Success. No rows returned.**
   - If you see an error, don't run it twice. Send the error text to your developer.
6. Left menu → **Project Settings** → **API Keys** (older projects: **API**). Copy these 3 values into a note:

| Supabase shows it as | Call it |
|---|---|
| Project URL (Settings → Data API) | `NEXT_PUBLIC_SUPABASE_URL` |
| `anon` / **publishable** key | `NEXT_PUBLIC_SUPABASE_ANON_KEY` |
| `service_role` / **secret** key | `SUPABASE_SERVICE_ROLE_KEY` ⚠ keep secret |

7. **Turn off public sign-up** (important): left menu → **Authentication** → **Sign In / Providers** → turn **off** "Allow new users to sign up" → **Save**. The app creates every login itself; leaving this on lets strangers make accounts.

### Step 2 — Put the app online (Vercel)

1. Go to **vercel.com** → **Sign up** → **Continue with GitHub**.
2. Click **Add New… → Project** → find the **Hazard** repo → **Import**.
3. **Root Directory**: click **Edit** → choose `b12-safety` → **Continue**.
4. Open **Environment Variables** and add these (name → value):

| Name | Value |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | from Step 1 |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | from Step 1 |
| `SUPABASE_SERVICE_ROLE_KEY` | from Step 1 |
| `SETUP_TOKEN` | make up a long password (12+ characters) |
| `AUTH_EMAIL_DOMAIN` | `phone.b12safety.invalid` |
| `CRON_SECRET` | make up another long password (16+ characters). Turns on the Monday job |
| `NEXT_PUBLIC_APP_URL` | optional: your app link, used in the WhatsApp message |
| `GOOGLE_SERVICE_ACCOUNT_JSON` | optional, see "Google Drive" below |

5. Click **Deploy**. Wait ~2 minutes. Vercel gives you a link like `https://b12-safety-xxxx.vercel.app`.

### Step 3 — Load the talks (+ demo data)

1. Open `https://YOUR-LINK.vercel.app/setup`
2. Type your `SETUP_TOKEN`.
3. Press **1. Load 52 talks** → wait for ✔.
4. **2. First Safety Manager login**: type your name + phone → **Create login + PIN** → write the PIN down (shown once).
5. (Test copy only) Press **3. Load demo data** → wait for ✔. Don't load demo data in the real one.
6. When you're done, go back to Vercel → Settings → Environment Variables → **delete `SETUP_TOKEN`** → Redeploy. This turns the setup page off.
   - Even while it's on: step 2 stops working once a real Safety Manager exists, and step 3 refuses once real people are added.
   - **Lost the only Safety Manager PIN?** Supabase → SQL Editor → `update public.profiles set active = false where phone = '+1XXXXXXXXXX';` (their 10 digits) → set `SETUP_TOKEN` again → `/setup` step 2 with the same phone → new PIN. Their records stay.

### Demo logins (test data only, from Step 3.4)

Open your link → **Log in** → type the phone → **Next** → type the PIN. Phones use the fake 555-01XX range.

| Role | Name | Phone | PIN |
|---|---|---|---|
| Admin / Safety Manager | Laura Méndez | (559) 555-0100 | 0000 |
| Foreman (Crew A + B) | Ramón Torres | (559) 555-0101 | 1111 |
| Crew A – Framing | José Hernández · Mike Johnson · Luis García | 555-0111 · 0112 · 0113 | 2001 · 2002 · 2003 |
| Crew B – Board & Tape | Carlos Ramírez · Dave Miller · Juan Pérez | 555-0114 · 0115 · 0116 | 2004 · 2005 · 2006 |

Demo history: **Crew A = green** (met yesterday). **Crew B = red** (no meeting for 12 working days). Luis missed the last Crew A meeting, and one guest ("Pedro") signed it.

---

## Videos (one file per talk, per language)

- Make each video in Canva from `content/video-scripts/NN-slug.md`, export **MP4, 720p**.
- Supabase → **Storage** → bucket **videos** → create a folder per talk → upload `en.mp4` and `es.mp4`.
  Example: `videos/27-heat-illness-outdoor/en.mp4`
- Phones only download **that week's** video, after the Safety Manager sends the week's talk.

---

## Using the app (workers)

1. Open the link on the phone → **Log in** (phone + PIN).
2. **Add to Home Screen** (iPhone: Share → Add to Home Screen · Android: ⋮ → Install app). Then it opens without signal.
3. Each week: **Start talk** → read or watch → key points → 3 questions (must get 3/3) → sign with finger.
4. No signal? It still works. The yellow bar says "1 waiting to upload" and it uploads by itself later.
5. 5 wrong PINs = locked for 15 minutes.

## Running a crew meeting (foremen, on a tablet)

1. Log in with your phone + PIN → **Start crew meeting**.
2. Pick crew, jobsite, talk (★ = this week's) and language → **Begin meeting**.
3. Play the video or read the talk out loud, go over the 5 key points, ask "What's one hazard on our site today?" and type what the crew says.
4. **Next: sign-in** → hand the tablet around: each worker taps their name and signs. Visitors: **+ Add person not listed**.
5. **Finish meeting**. Works with no signal; it uploads by itself later.

## Safety Manager (admin)

Log in with your phone + PIN → **Dashboard**.

| Every week (Monday) | Where |
|---|---|
| Check red/amber crews and the overdue list | Dashboard |
| Use the suggested talk (or change it, with a reason); different talk per crew if needed | Weekly talk |
| **Send this week's talk** → **Copy** the WhatsApp message → paste in the crew group | Weekly talk |

| When needed | Where |
|---|---|
| New hire: add them, give them the 4-digit PIN in person | People → + Add person |
| Forgot PIN / locked out | People → Reset PIN |
| Someone quit | People → Deactivate (their records stay) |
| Holidays, worked Saturdays, rain-outs | Calendar |
| Sign-in sheet PDF for a meeting, weekly CSV/PDF, Save to Google Drive | Reports |
| Hazard reports from the crews | Hazards (red dot = new) |

### Google Drive (optional)

The app always keeps its own copy. To also copy reports to Drive:

1. Google Cloud Console → new project → enable **Google Drive API** → **Service account** → **Keys → Add key → JSON** (downloads a file).
2. In Google Drive, the folder must be in a **Shared drive** (needs Google Workspace). Add the service account's email as **Content manager**.
3. Vercel → Environment Variables → `GOOGLE_SERVICE_ACCOUNT_JSON` = paste the whole JSON file → Redeploy.
4. App → Settings → **Google Drive folder ID** = the part after `/folders/` in the folder's link → Save.
5. Reports → **Save to Google Drive** to test.

---

## For developers

### Local Supabase (Docker, no account needed)

```bash
cd b12-safety
npm install
npm run local:up               # Postgres + Auth + REST + Storage on localhost:54321, loads setup.sql, writes .env.local
npm run content:load && npm run seed:demo
npm run dev                    # http://localhost:3000
npm run local:down             # stop + wipe
```

### Everyday commands

```bash
cp .env.example .env.local     # (hosted Supabase) fill in values
npm test                       # unit + database tests (PGlite: real Postgres in WASM, no Docker)
npm run build && npm start -- -p 3124 &
npm run test:e2e               # API + real-browser tests (needs local stack + app on :3124)
npm run content:check          # validates all talks + rewrites content/REVIEW.md
npm run db:setup-sql           # rebuilds supabase/setup.sql from supabase/migrations/
npm run content:load           # loads talks via service role (same as /setup step 1)
npm run seed:demo              # demo data (same as /setup step 2)
npm run pdf:sample             # rebuilds docs/b12-safety/samples/sign-in-sheet-SAMPLE.pdf (no DB needed)
npm run dev
```

| Folder | What |
|---|---|
| `supabase/migrations/` | Schema, triggers (append-only, quiz gate), RLS, storage policies |
| `content/` | Talks JSON, video scripts, style guide, REVIEW list |
| `lib/` | `workdays.ts` (1509(e) working-day math), `brand.ts` (logo/colors/legal name), `pdf/` (branded sign-in sheet), content schema, seed, auth helpers |
| `public/brand/` | B12 logo + app icons |
| `tests/db/` | Immutability, quiz gating, RLS: run against the real migrations |
| `tests/unit/` | Working days, content, phone/PIN, lockout, quiz, sync rules, offline outbox |
| `tests/e2e/` | Login/lockout, sync security, full phone flow + offline (Playwright) |
| `local/` | Docker Compose for a local Supabase (dev/E2E only) |
| `app/home/` | Employee app (offline): home, talk flow, video |
| `app/crew/` | Crew Sign Mode (foreman tablet, offline) |
| `app/admin/` | Safety Manager: dashboard, weekly talk, people, crews, calendar, settings |
| `lib/admin/` | Dashboard math, week plan, WhatsApp text, PINs |
| `lib/reports/` | Report data, CSV, PDFs, Google Drive upload, weekly export |
| `app/api/reports/`, `app/api/cron/weekly/` | Report downloads, Save to Drive, Monday job |
| `lib/client/` | Browser-side: IndexedDB, outbox sync, device/GPS, language |
| `lib/sync/` | Sync item schema (shared) + server processing |
| `public/sw.js` | Service worker (offline app shell) |

**Security notes:** see [`../docs/b12-safety/SECURITY.md`](../docs/b12-safety/SECURITY.md) (what's protected, known limits).

**Records are append-only.** Database triggers block UPDATE/DELETE/TRUNCATE on signatures, meetings, talk versions, assignments and releases, even for the service role. To fix a record, insert a new row with `corrects_signature_id` and a `correction_note`.

### Editing a talk
Change the JSON, **increase `version`**, run `npm run content:check`, then `/setup` step 1 (or `npm run content:load`). Old signatures keep pointing to the version people actually signed.
