#!/usr/bin/env python3
"""Build ronin/coach/RONIN_COACH_STANDARD_1PAGE.pdf — B&W, large watermark, EN page + ES page."""
from pathlib import Path

from reportlab.lib import colors
from reportlab.lib.pagesizes import letter
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.units import inch
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import (Paragraph, SimpleDocTemplate, Spacer, Table,
                                TableStyle, PageBreak)

OUT = Path(__file__).resolve().parents[1] / "coach" / "RONIN_COACH_STANDARD_1PAGE.pdf"
W, H = letter
FONT_DIR = "/usr/share/fonts/truetype/dejavu/"
pdfmetrics.registerFont(TTFont("DV", FONT_DIR + "DejaVuSans.ttf"))
pdfmetrics.registerFont(TTFont("DV-B", FONT_DIR + "DejaVuSans-Bold.ttf"))
pdfmetrics.registerFont(TTFont("DV-I", FONT_DIR + "DejaVuSans.ttf"))
pdfmetrics.registerFontFamily("DV", normal="DV", bold="DV-B", italic="DV-I", boldItalic="DV-B")

H1 = ParagraphStyle("h1", fontName="DV-B", fontSize=21, leading=25, spaceAfter=1)
SUB = ParagraphStyle("sub", fontName="DV-I", fontSize=9.5, leading=12, textColor=colors.HexColor("#444444"))
H2 = ParagraphStyle("h2", fontName="DV-B", fontSize=11.5, leading=14, spaceBefore=10, spaceAfter=3)
BODY = ParagraphStyle("b", fontName="DV", fontSize=9.2, leading=13)
CELL = ParagraphStyle("c", parent=BODY, fontSize=8.6, leading=10.6)
CELLB = ParagraphStyle("cb", parent=CELL, fontName="DV-B")
HEADW = ParagraphStyle("hw", parent=CELLB, textColor=colors.white)


def watermark(canvas, _doc):
    canvas.saveState()
    canvas.setFillColor(colors.Color(0, 0, 0, alpha=0.06))
    canvas.setFont("DV-B", 150)
    canvas.translate(W / 2, H / 2)
    canvas.rotate(45)
    canvas.drawCentredString(0, -50, "RONIN")
    canvas.restoreState()
    canvas.setFont("DV", 7)
    canvas.setFillColor(colors.HexColor("#666666"))
    canvas.drawRightString(W - 0.5 * inch, 0.35 * inch, "Ronin Jiu Jitsu · Coach Standard v1 · Dec 2026")


def table(rows, widths, head=True):
    data = [[Paragraph(str(c), HEADW if (head and i == 0) else CELL) for c in r] for i, r in enumerate(rows)]
    t = Table(data, colWidths=widths, repeatRows=1 if head else 0)
    style = [("GRID", (0, 0), (-1, -1), 0.4, colors.HexColor("#888888")),
             ("VALIGN", (0, 0), (-1, -1), "TOP"),
             ("TOPPADDING", (0, 0), (-1, -1), 2.5), ("BOTTOMPADDING", (0, 0), (-1, -1), 2.5),
             ("LEFTPADDING", (0, 0), (-1, -1), 3), ("RIGHTPADDING", (0, 0), (-1, -1), 3)]
    if head:
        style += [("BACKGROUND", (0, 0), (-1, 0), colors.black), ("TEXTCOLOR", (0, 0), (-1, 0), colors.white)]
    t.setStyle(TableStyle(style))
    return t


def two_col(left, right, gap=0.2 * inch):
    full = W - 1.0 * inch
    half = (full - gap) / 2
    t = Table([[left, "", right]], colWidths=[half, gap, half])
    t.setStyle(TableStyle([("VALIGN", (0, 0), (-1, -1), "TOP"), ("LEFTPADDING", (0, 0), (-1, -1), 0),
                           ("RIGHTPADDING", (0, 0), (-1, -1), 0)]))
    return t


def bullets(items):
    return [Paragraph(f"☐ {i}", BODY) for i in items]


CONTENT = {
    "en": {
        "title": "THE RONIN COACH STANDARD",
        "sub": "Goal: students leave better, safe, and wanting to come back. Measured by attendance, retention, scorecard.",
        "flow_h": "1. CLASS FLOW — 60 MIN (non-negotiable)",
        "flow": [["Block", "Adults", "Kids", "What"],
                 ["Warm-up GAME", "10", "12", "Game from today's position"],
                 ["Technique", "20", "18", "Adults 1 chain · Kids max 2, as a game"],
                 ["Drill", "15", "12", "Reps → reactive · Kids max 5/side"],
                 ["Positional", "12", "14", "Today's position, clear win rule"],
                 ["Debrief", "3", "4", "1 cue + 1 question"]],
        "nn_h": "2. THE 10 NON-NEGOTIABLES",
        "nn": ["<b>Early</b> — on mat 10 min before, mats clean, plan ready",
               "<b>On time</b> — start and end on the minute",
               "<b>Follow the map</b> — this month's position only",
               "<b>Talk less</b> — demo ≤ 3 min, students moving 70%+",
               "<b>Games have rules</b> — who wins, how, constraint, reset",
               "<b>Names</b> — greet every student by name",
               "<b>New student</b> — greet at door, good partner, talk 2 min after",
               "<b>Safety</b> — pair by size/age, tap = stop, kids: no slams/cranks",
               "<b>Debrief</b> — one cue, ask don't lecture",
               "<b>Log it tonight</b> — Class Log: attendance, new, injuries"],
        "before_h": "3. BEFORE CLASS", "before": ["Mats clean", "Know position + game + cue", "Who's new? Who's missing?", "Phone away"],
        "after_h": "4. AFTER CLASS", "after": ["Talk to every new/trial student", "Class Log same night", "Injury → Head Coach + parent today", "Absent 10+ days → WhatsApp"],
        "game_h": "5. GAME TEMPLATE (ecological)",
        "game": [["Field", "Example — Closed Guard"], ["Position", "Closed guard"], ["Bottom goal", "Break posture, hold 3 sec"],
                 ["Top goal", "Stand OR posture 3 sec"], ["Constraint", "No subs (bottom) · no hands on mat (top)"],
                 ["Reset / Win", "Reset on win · switch 1 min · most points in 3 min"]],
        "score_h": "6. MONTHLY SCORE",
        "score": [["Area", "Wt", "Measured by"], ["Observation", "40%", "1 class/mo, 10 items × 0–2"],
                  ["Reliability", "25%", "Taught ÷ scheduled + on time"], ["Retention", "25%", "New students active @30d"],
                  ["Admin", "10%", "Class Log same night"]],
        "tiers": "<b>≥90%</b> top bonus · <b>80–89%</b> bonus · <b>70–79%</b> coaching plan · <b>&lt;70%</b> review",
        "cue_h": "7. HOW TO CORRECT",
        "wa_h": "8. ABSENT 10+ DAYS — WHATSAPP",
        "wa": "Hey [Name]! We missed you on the mat this week. Everything good? This month we're on [position] — perfect time to jump back in. See you [day]?",
        "cue": "1 correction at a time · 3-word cues (\"elbows in\") · fix it through the game (add a constraint) · praise a specific thing · kids: \"Show me!\"",
    },
    "es": {
        "title": "EL ESTÁNDAR DEL COACH RONIN",
        "sub": "Meta: que el alumno salga mejor, seguro y con ganas de regresar. Se mide con asistencia, retención y scorecard.",
        "flow_h": "1. ESTRUCTURA DE CLASE — 60 MIN (no negociable)",
        "flow": [["Bloque", "Adultos", "Niños", "Qué"],
                 ["Calentamiento JUEGO", "10", "12", "Juego de la posición del día"],
                 ["Técnica", "20", "18", "Adultos 1 cadena · Niños máx 2, como juego"],
                 ["Drill", "15", "12", "Reps → reactivo · Niños máx 5/lado"],
                 ["Posicional", "12", "14", "Posición del día, regla clara para ganar"],
                 ["Cierre", "3", "4", "1 clave + 1 pregunta"]],
        "nn_h": "2. LOS 10 NO NEGOCIABLES",
        "nn": ["<b>Temprano</b> — en tatami 10 min antes, limpio, plan listo",
               "<b>Puntual</b> — empieza y termina al minuto",
               "<b>Sigue el mapa</b> — solo la posición del mes",
               "<b>Habla menos</b> — demo ≤ 3 min, alumnos moviéndose 70%+",
               "<b>Juegos con reglas</b> — quién gana, cómo, restricción, reinicio",
               "<b>Nombres</b> — saluda a cada alumno por su nombre",
               "<b>Alumno nuevo</b> — recíbelo, buen compañero, platica 2 min al final",
               "<b>Seguridad</b> — parejas por tamaño/edad, tap = alto, niños: sin azotes",
               "<b>Cierre</b> — una clave, pregunta no sermonees",
               "<b>Regístralo hoy</b> — Bitácora: asistencia, nuevos, lesiones"],
        "before_h": "3. ANTES DE CLASE", "before": ["Tatami limpio", "Sé posición + juego + clave", "¿Quién es nuevo? ¿Quién falta?", "Celular guardado"],
        "after_h": "4. DESPUÉS DE CLASE", "after": ["Platica con cada nuevo/prueba", "Bitácora esa misma noche", "Lesión → Head Coach + papás hoy", "10+ días sin venir → WhatsApp"],
        "game_h": "5. PLANTILLA DE JUEGO (ecológico)",
        "game": [["Campo", "Ejemplo — Guardia Cerrada"], ["Posición", "Guardia cerrada"], ["Meta abajo", "Romper postura, sostener 3 seg"],
                 ["Meta arriba", "Pararse O postura 3 seg"], ["Restricción", "Sin sumisiones (abajo) · sin manos al piso (arriba)"],
                 ["Reinicio / Gana", "Reinicia al ganar · cambian 1 min · más puntos en 3 min"]],
        "score_h": "6. EVALUACIÓN MENSUAL",
        "score": [["Área", "Peso", "Se mide con"], ["Observación", "40%", "1 clase/mes, 10 puntos × 0–2"],
                  ["Confiabilidad", "25%", "Dadas ÷ programadas + puntual"], ["Retención", "25%", "Nuevos activos a 30 días"],
                  ["Administración", "10%", "Bitácora la misma noche"]],
        "tiers": "<b>≥90%</b> bono máximo · <b>80–89%</b> bono · <b>70–79%</b> plan de mejora · <b>&lt;70%</b> revisión",
        "cue_h": "7. CÓMO CORREGIR",
        "wa_h": "8. 10+ DÍAS SIN VENIR — WHATSAPP",
        "wa": "¡Hola [Nombre]! Te extrañamos en el tatami. ¿Todo bien? Este mes estamos en [posición] — buen momento para regresar. ¿Te esperamos el [día]?",
        "cue": "1 corrección a la vez · claves de 3 palabras (\"codos adentro\") · corrige con el juego (agrega restricción) · felicita algo específico · niños: \"¡Enséñame!\"",
    },
}


def page(c):
    half = (W - 1.0 * inch - 0.2 * inch) / 2
    story = [Paragraph(c["title"], H1), Paragraph(c["sub"], SUB), Spacer(1, 4)]
    left = [Paragraph(c["flow_h"], H2), table(c["flow"], [1.05 * inch, 0.68 * inch, 0.5 * inch, half - 2.23 * inch]),
            Paragraph(c["before_h"], H2), *bullets(c["before"]),
            Paragraph(c["after_h"], H2), *bullets(c["after"])]
    right = [Paragraph(c["nn_h"], H2)] + [Paragraph(f"<b>{i}.</b> {t}", BODY) for i, t in enumerate(c["nn"], 1)]
    story.append(two_col(left, right))
    left2 = [Paragraph(c["game_h"], H2), table(c["game"], [1.1 * inch, half - 1.1 * inch])]
    right2 = [Paragraph(c["score_h"], H2), table(c["score"], [1.1 * inch, 0.45 * inch, half - 1.55 * inch]),
              Spacer(1, 3), Paragraph(c["tiers"], BODY)]
    story.append(two_col(left2, right2))
    story += [Paragraph(c["cue_h"], H2), Paragraph(c["cue"], BODY),
              Paragraph(c["wa_h"], H2), Paragraph(f"<i>\u201c{c['wa']}\u201d</i>", BODY)]
    return story


def build():
    doc = SimpleDocTemplate(str(OUT), pagesize=letter, leftMargin=0.5 * inch, rightMargin=0.5 * inch,
                            topMargin=0.5 * inch, bottomMargin=0.55 * inch,
                            title="Ronin Coach Standard", author="Ronin Jiu Jitsu")
    story = page(CONTENT["en"]) + [PageBreak()] + page(CONTENT["es"])
    doc.build(story, onFirstPage=watermark, onLaterPages=watermark)
    print(f"Saved {OUT}")


if __name__ == "__main__":
    build()
