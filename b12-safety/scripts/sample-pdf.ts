/** Writes a sample branded sign-in sheet (demo data, no database) so the PDF look can be reviewed. */
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { BRAND } from "../lib/brand";
import { buildSignInSheetPdf } from "../lib/pdf/sign-in-sheet";
import { fakeSignaturePng } from "../lib/seed/png";
import { DEMO } from "../lib/seed/demo-data";

const root = join(import.meta.dirname, "..");
const talk = JSON.parse(readFileSync(join(root, "content/talks/27-heat-illness-outdoor.json"), "utf8"));
const crewA = DEMO.people.filter((p) => p.crew === 0);
const pdf = await buildSignInSheetPdf(
  {
    talkNumber: talk.number ?? 27,
    talkVersion: talk.version ?? 1,
    titleEn: talk.en.title,
    titleEs: talk.es.title,
    date: "Mon, Dec 7, 2026",
    crew: DEMO.crews[0].name,
    jobsite: DEMO.jobsites[0].name,
    foreman: "Ramón Torres",
    mode: "crew",
    recordId: "SAMPLE-0001",
    generatedAt: "2026-12-07 07:31 PT",
    rows: [
      ...crewA.slice(0, 2).map((p, i) => ({ name: p.name, kind: "employee" as const, time: `7:0${4 + i} AM`, signaturePng: fakeSignaturePng(i + 1) })),
      { name: "Pedro Sánchez", kind: "guest" as const, time: "7:06 AM", signaturePng: fakeSignaturePng(9), note: "Guest – ABC Electric" },
    ],
  },
  readFileSync(join(root, BRAND.logoFile)),
);
const out = join(root, "..", "docs/b12-safety/samples/sign-in-sheet-SAMPLE.pdf");
mkdirSync(join(out, ".."), { recursive: true });
writeFileSync(out, pdf);
console.log(`✓ wrote ${out} (${pdf.length} bytes)`);
