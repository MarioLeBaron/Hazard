# B12 Safety — Content Style Guide (talks + video scripts)

Audience: commercial drywall / metal framing / interiors crews in California. Many workers read at a basic level; many prefer Spanish.

## Talk JSON — `/content/talks/NN-slug.json`

```jsonc
{
  "number": 1,                       // 1–52
  "slug": "iipp-reporting-injuries", // kebab-case, matches file name after "NN-"
  "category": "Program",             // one of: Program, PPE, Falls, Access, Tools, Electrical, Health, Heat, Fire, Emergency, Equipment, Material Handling, Environment, Wellness, Culture
  "version": 1,
  "cal_osha_refs": ["T8 CCR 3203"],  // ONLY citations you are highly confident in. If anything is uncertain add the literal string "REVIEW".
  "review_notes": [],                // one line per uncertain item, e.g. "Verify section number for mobile scaffolds (possibly 1646)". Also flag any uncertain number/fact in the script.
  "quiz_key": [1, 0, 2],             // index (0-2) of correct option for each question; same for EN and ES
  "en": {
    "title": "…",
    "script": "…",                   // 250–310 words, paragraphs separated by \n\n
    "key_points": ["…","…","…","…","…"], // exactly 5, each ≤ 15 words
    "quiz": [ { "question": "…", "options": ["…","…","…"] } ], // exactly 3 questions, exactly 3 options each
    "video_url": null                // filled in later after upload
  },
  "es": { same shape, natural Mexican Spanish }
}
```

## Script rules
- Spoken, plain language, ~6th-grade reading level. Short sentences. "You" and "we". No legal jargon.
- 250–310 words (target 280). Takes ~2 minutes out loud.
- Open with the topic in one line. Include **at least two real jobsite examples from drywall/framing/interiors work** (hanging board, stud cutting, stilts, baker scaffolds, scissor lifts, taping/sanding, screw guns, chop saws, powder-actuated tools, loading board, tenant improvements, occupied buildings, etc.).
- One clear "do this" section. End EXACTLY with:
  - EN: `What's one hazard on our site today related to this?`
  - ES: `¿Qué peligro hay hoy en nuestra obra relacionado con esto?`
- Never invent numbers. Only use specific thresholds you are confident are correct for California (e.g. heat: shade at 80°F, high-heat procedures at 95°F, trench permit at 5 ft). If unsure, speak generally ("follow the manufacturer's rating", "ask your foreman") and add a `review_notes` line.
- Mention "California" / "Cal/OSHA" where relevant but don't read citations aloud.
- No names of real people or companies. Use generic roles: foreman, safety manager, the GC.
- Gender-neutral (e.g. "the person who…", not "the guy who…").

## Spanish rules
- Write it natively — natural Mexican construction Spanish as spoken on US jobsites. Not a word-for-word translation. Same facts, same quiz answers order.
- Vocabulary: obra, mayordomo (foreman), tablaroca / hojas de tablaroca, postes / canales (studs/track), andamio, andamio rodante (baker), plataforma de tijera (scissor lift), escalera, casco, lentes de seguridad, guantes, tapones para los oídos, cúter (utility knife), pistola de tornillos (screw gun), sierra, pistola de pólvora / clavadora de pólvora (PAT), extensión (extension cord), polvo, respirador, arnés.
- Tú form for the listener, "ustedes" when addressing the crew.

## Key points
Exactly 5. Action-first ("Tie off above 6 feet" style — but only with numbers you're sure of). ≤ 15 words each.

## Quiz
3 questions, 3 options each, one clearly correct, wrong options plausible but not tricky. Mix the correct index (don't make them all 0). Test the most important behavior, not trivia or citation numbers.

## Video script — `/content/video-scripts/NN-slug.md`
Ready for Canva, 16:9 (works on tablets in Crew Sign Mode), ~2:00.

```markdown
# NN — English Title / Título en español

- Length: ~2:00 · Format: 16:9 · Style: bold safety-yellow (#FFD400) on black titles, real jobsite footage/photos
- Cal/OSHA: (same refs as JSON)

## English

| Time | Scene / B-roll idea | On-screen text | Voiceover |
|------|---------------------|----------------|-----------|
| 0:00–0:08 | … | … | … |
… (8–12 rows, voiceover adapted from the talk script, tighter; total ~250 words)

**End card (1:50–2:00):** On-screen: "What's one hazard on our site today?" + B12 Safety logo

## Español

| Tiempo | Escena / B-roll | Texto en pantalla | Voz en off |
|--------|-----------------|-------------------|------------|
…

**Cierre:** "¿Qué peligro hay hoy en nuestra obra?" + logo B12 Safety

## Canva notes
- 3–5 bullets: suggested stock search terms, icons, where to put key-point callouts.
```
On-screen text: ≤ 7 words per card. B-roll must be things a small company can shoot with a phone on its own jobsite or find as stock.
