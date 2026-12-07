#!/usr/bin/env node
// Validates /content/talks/*.json + /content/video-scripts/*.md and writes /content/REVIEW.md.
// No dependencies on purpose: runs before `npm install`.
// Usage: node scripts/check-content.mjs [--only 1,2,3] [--no-review-file]
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const talksDir = path.join(root, "content", "talks");
const vsDir = path.join(root, "content", "video-scripts");
const args = process.argv.slice(2);
const onlyIdx = args.indexOf("--only");
const only = onlyIdx >= 0 ? new Set(args[onlyIdx + 1].split(",").map(Number)) : null;

export const END_EN = "What's one hazard on our site today related to this?";
export const END_ES = "¿Qué peligro hay hoy en nuestra obra relacionado con esto?";
export const WORDS = { en: [250, 310], es: [250, 345] };
export const MAX_FK_GRADE = 7.0; // ~6th grade target, small tolerance for the estimator

const words = (s) => s.trim().split(/\s+/).filter(Boolean);
function syllables(w) {
  w = w.toLowerCase().replace(/[^a-z]/g, "");
  if (!w) return 0;
  if (w.length <= 3) return 1;
  w = w.replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/, "").replace(/^y/, "");
  const m = w.match(/[aeiouy]{1,2}/g);
  return Math.max(1, m ? m.length : 1);
}
export function fkGrade(text) {
  const sentences = Math.max(1, (text.match(/[.!?]+(\s|$)/g) || []).length);
  const ws = words(text);
  const syl = ws.reduce((n, w) => n + syllables(w), 0);
  return 0.39 * (ws.length / sentences) + 11.8 * (syl / ws.length) - 15.59;
}

const errors = [];
const reviews = [];
const err = (f, m) => errors.push(`${f}: ${m}`);

const files = fs.readdirSync(talksDir).filter((f) => f.endsWith(".json")).sort();
const seen = new Set();
for (const file of files) {
  const m = file.match(/^(\d{2})-([a-z0-9-]+)\.json$/);
  if (!m) { err(file, "bad file name (NN-slug.json)"); continue; }
  const num = Number(m[1]);
  if (only && !only.has(num)) continue;
  let d;
  try { d = JSON.parse(fs.readFileSync(path.join(talksDir, file), "utf8")); }
  catch (e) { err(file, "invalid JSON: " + e.message); continue; }
  if (d.number !== num) err(file, `number ${d.number} != file ${num}`);
  if (d.slug !== m[2]) err(file, `slug ${d.slug} != file ${m[2]}`);
  if (seen.has(num)) err(file, "duplicate number"); seen.add(num);
  if (typeof d.category !== "string" || !d.category) err(file, "category missing");
  if (d.version !== 1) err(file, "version must be 1 for seed");
  if (!Array.isArray(d.cal_osha_refs) || d.cal_osha_refs.length === 0) err(file, "cal_osha_refs must be non-empty array");
  if (!Array.isArray(d.review_notes)) err(file, "review_notes must be array");
  if ((d.cal_osha_refs || []).includes("REVIEW") && !(d.review_notes || []).length) err(file, "REVIEW in refs but no review_notes");
  if (!Array.isArray(d.quiz_key) || d.quiz_key.length !== 3 || !d.quiz_key.every((k) => [0, 1, 2].includes(k))) err(file, "quiz_key must be 3 ints in 0..2");
  else if (new Set(d.quiz_key).size === 1) err(file, "quiz_key: vary the correct answer position");
  for (const lang of ["en", "es"]) {
    const c = d[lang];
    if (!c) { err(file, `missing ${lang}`); continue; }
    if (!c.title) err(file, `${lang}.title missing`);
    const wc = words(c.script || "").length;
    const [lo, hi] = WORDS[lang];
    if (wc < lo || wc > hi) err(file, `${lang}.script ${wc} words (want ${lo}-${hi})`);
    const end = lang === "en" ? END_EN : END_ES;
    if (!(c.script || "").trim().endsWith(end)) err(file, `${lang}.script must end with: ${end}`);
    if (!Array.isArray(c.key_points) || c.key_points.length !== 5) err(file, `${lang}.key_points must be 5`);
    else c.key_points.forEach((k, i) => { if (words(k).length > 15) err(file, `${lang}.key_points[${i}] > 15 words`); });
    if (!Array.isArray(c.quiz) || c.quiz.length !== 3) err(file, `${lang}.quiz must be 3 questions`);
    else c.quiz.forEach((q, i) => {
      if (!q.question) err(file, `${lang}.quiz[${i}].question missing`);
      if (!Array.isArray(q.options) || q.options.length !== 3) err(file, `${lang}.quiz[${i}] must have 3 options`);
    });
    if (!("video_url" in c)) err(file, `${lang}.video_url key missing (use null)`);
    if (lang === "en" && c.script) {
      const g = fkGrade(c.script);
      if (g > MAX_FK_GRADE) err(file, `en.script reading grade ${g.toFixed(1)} > ${MAX_FK_GRADE}`);
    }
  }
  if ((d.cal_osha_refs || []).includes("REVIEW") || (d.review_notes || []).length)
    reviews.push({ num, title: d.en?.title, refs: d.cal_osha_refs, notes: d.review_notes });

  const vs = path.join(vsDir, file.replace(/\.json$/, ".md"));
  if (!fs.existsSync(vs)) err(file, "video script missing: " + path.relative(root, vs));
  else {
    const t = fs.readFileSync(vs, "utf8");
    for (const h of ["## English", "## Español", "## Canva notes"]) if (!t.includes(h)) err(path.basename(vs), `missing "${h}"`);
    if ((t.match(/^\|/gm) || []).length < 16) err(path.basename(vs), "scene tables look too short");
  }
}
if (!only) for (let n = 1; n <= 52; n++) if (!seen.has(n)) err("content", `talk ${String(n).padStart(2, "0")} missing`);

if (!only && !args.includes("--no-review-file")) {
  const lines = ["# Content REVIEW list", "", "Auto-generated by `node scripts/check-content.mjs`. A qualified safety person must clear every item before rollout.", "", "| # | Talk | Refs | What to check |", "|---|---|---|---|"];
  for (const r of reviews) lines.push(`| ${r.num} | ${r.title} | ${r.refs.join(", ")} | ${r.notes.join("<br>") || "-"} |`);
  lines.push("", `Talks with open items: **${reviews.length} / ${seen.size}**`, "", "Also review for ALL talks: Spanish wording, jobsite fit, and that quiz answers match company policy.");
  fs.writeFileSync(path.join(root, "content", "REVIEW.md"), lines.join("\n") + "\n");
}

if (errors.length) { console.error(errors.map((e) => "✗ " + e).join("\n")); console.error(`\n${errors.length} problem(s)`); process.exit(1); }
console.log(`✓ ${seen.size} talk(s) OK${only ? " (subset)" : ""}; ${reviews.length} with REVIEW items`);
