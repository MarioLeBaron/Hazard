# B12 brand spec (B12 Safety app + PDFs)

**Source:** no file called "B12 brand manual" was found in Google Drive, Gmail or Dropbox. This spec comes from the **official B12 letterhead** (`Dropbox / B12 Drywall, Inc / Templates / Letter Head.docx`), using its logo image, the logo's exact colors and the footer text. All values live in `b12-safety/lib/brand.ts`. To change anything, edit that one file (and `supabase/migrations/0005_brand.sql` for the DB copy).

## Legal name + address

| Field | Value | Where it's from |
|---|---|---|
| Legal name | **B12 Drywall, Inc.** | Letterhead footer and signature block; MK Consult invoices |
| Short name | B12 Drywall | Letterhead body |
| Address | 11467 Sunrise Gold Circle, Suite 8, Rancho Cordova, CA 95742 | Letterhead footer ("Cir #8") |

## Logo

| File | Use |
|---|---|
| `b12-safety/public/brand/b12-logo.png` (352×344) | App header + every PDF (top-left, 64 pt tall) |
| `public/brand/icon-192.png`, `icon-512.png` | Browser/phone icon (PWA in Phase 2) |

- Upright version from the letterhead: red block, white oval with taping knife, black "B12 inc", red "DRYWALL".
- Keep it on white. On dark backgrounds, put it on a white tile (same as the app header).
- Don't stretch, recolor or crop it.

## Colors

| Name | Hex | Use |
|---|---|---|
| B12 Red | `#FC0009` | Logo; PDF brand rule under the header; legal name in the PDF header |
| B12 Black | `#231F20` | PDF text, table header bar, footer rule |
| Rule gray | `#BFBFBF` | PDF table lines |
| Safety yellow (app only) | `#FFD400` | App buttons/accents. **Kept on purpose:** red is the dashboard's "overdue" color, so B12 Red is not used for app buttons |

## Type

| Where | Font |
|---|---|
| Letterhead | Franklin Gothic Heavy (footer), Arial (body) |
| PDFs | Helvetica Bold / Helvetica (built-in PDF fonts, Arial-equivalent; nothing to license or ship; Spanish accents OK) |
| App | System sans (fast on phones) |

## PDF layout (sign-in sheet)

1. Logo top-left, then **TOOLBOX TALK SIGN-IN SHEET** / *Hoja de firmas – Charla de seguridad* / **B12 Drywall, Inc.** in red.
2. 4 pt B12 Red rule across the page.
3. Meeting info: talk # + version, date, topic EN, topic ES, crew, jobsite, trainer, mode.
4. Table: # · Name · Type (employee/guest) · Time · Signature image. 11 rows per page.
5. Footer on every page: **B12 Drywall, Inc.** + address · Page X of Y · record id · generated time · "Supports Cal/OSHA T8 CCR 1509(e) toolbox meetings".

Sample: [`samples/sign-in-sheet-SAMPLE.pdf`](samples/sign-in-sheet-SAMPLE.pdf) (demo data). Rebuild it with `npm run pdf:sample`.

## Open items (REVIEW)

- A newer logo file (`B12 LOGO PIC.png`, June 2026) is a **sideways** layout in orange-red `#ED452F`. The letterhead version (upright, red `#FC0009`) is used. Swap the file if the newer one is the current standard.
- Other entity names seen in Dropbox, **not** used: "B12 Drywall & Paint", "LSF Drywall, Inc", "Construction (B12 Inc)". Tell me if any of them should appear on safety PDFs.
- CSLB license # is not printed (not needed for training records). It can go in the footer if you want it there.
