#!/usr/bin/env python3
"""Build ronin/coach/02_COACH_SCORECARD.xlsx (Excel / Google Sheets compatible)."""
from pathlib import Path

from openpyxl import Workbook
from openpyxl.formatting.rule import FormulaRule
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.utils import get_column_letter
from openpyxl.worksheet.datavalidation import DataValidation

OUT = Path(__file__).resolve().parents[1] / "coach" / "02_COACH_SCORECARD.xlsx"
ROWS = 500  # pre-formatted data rows per log sheet

BLACK = PatternFill("solid", fgColor="000000")
GRAY = PatternFill("solid", fgColor="D9D9D9")
LIGHT = PatternFill("solid", fgColor="F2F2F2")
WHITE_B = Font(bold=True, color="FFFFFF")
BOLD = Font(bold=True)
THIN = Side(style="thin", color="999999")
BOX = Border(left=THIN, right=THIN, top=THIN, bottom=THIN)
WRAP = Alignment(wrap_text=True, vertical="top")
CENTER = Alignment(horizontal="center", vertical="center", wrap_text=True)

CLASSES = ["Kids 5-8 Gi", "Kids 5-8 NoGi", "Kids 9-12 Gi", "Kids 9-12 NoGi",
           "Adults Gi", "Adults NoGi", "Adults 10am", "Adults Open Mat",
           "Boxing 8-12", "Boxing 13+", "Minis 4-5"]
COACHES = ["Mario", "Coach 2", "Coach 3", "Coach 4", "Coach 5"]
OBS_ITEMS = [
    ("Early & ready", "Not on mat early / no plan", "On time, plan unclear", "On mat 10 min early, mats clean, knows plan"),
    ("On time", "Started or ended 5+ min off", "1-4 min off", "Starts and ends on the minute"),
    ("Followed map", "Taught something else", "Right position, off-plan", "This month's position + written plan"),
    ("Time blocks", "Skipped a block", "All blocks, timing off", "All 5 blocks, on time"),
    ("Talk time", "Long lectures, students idle", "Some long demos", "Demo <= 3 min, students moving 70%+"),
    ("Game rules", "No game / chaos", "Game, rules unclear", "Clear goal, constraint, reset, win"),
    ("Corrections", "None or vague", "Several at once", "1 short specific cue per pair"),
    ("Safety & pairing", "Mismatched pairs / unsafe", "Mostly safe", "Paired by size/level, tap respected"),
    ("Names & new students", "No names, new student alone", "Some names", "Every name + new-student protocol"),
    ("Debrief", "None", "Lecture", "1 cue + 1 question"),
]


def header(ws, row, labels, widths=None):
    for c, label in enumerate(labels, 1):
        cell = ws.cell(row=row, column=c, value=label)
        cell.fill, cell.font, cell.alignment, cell.border = BLACK, WHITE_B, CENTER, BOX
    if widths:
        for c, w in enumerate(widths, 1):
            ws.column_dimensions[get_column_letter(c)].width = w
    ws.freeze_panes = ws.cell(row=row + 1, column=1)


def title(ws, text, sub):
    ws["A1"] = text
    ws["A1"].font = Font(bold=True, size=14)
    ws["A2"] = sub
    ws["A2"].font = Font(italic=True, color="555555")


def grid(ws, r1, r2, c1, c2):
    for r in range(r1, r2 + 1):
        for c in range(c1, c2 + 1):
            ws.cell(row=r, column=c).border = BOX


def build():
    wb = Workbook()

    # ---------------- README ----------------
    ws = wb.active
    ws.title = "README"
    title(ws, "RONIN COACH SCORECARD", "Fill grey-header tabs. Black-header columns with formulas calculate themselves.")
    steps = [
        ("1. Settings", "Put coach names, base pay and bonus %. PROPOSAL numbers — change them."),
        ("2. Class Log", "Coach fills 1 row per class, same night (date, class, students, new, on time, injury)."),
        ("3. Observation Log", "Head Coach watches 1 class per coach per month. Score 10 items 0-2 (see Rubric)."),
        ("4. At-Risk", "Student list + last class date. 10+ days = TEXT THEM (script in Coach Standard)."),
        ("5. Monthly KPIs", "Type month (yyyy-mm) + coach + scheduled classes + new students still active at 30 days. Rest is automatic."),
        ("Score", "Observation 40% · Reliability 25% · Retention 25% · Admin 10%"),
        ("Tiers", ">=90% Top bonus · 80-89% Bonus · 70-79% Coaching plan · <70% Review"),
    ]
    for i, (a, b) in enumerate(steps, 4):
        ws.cell(row=i, column=1, value=a).font = BOLD
        ws.cell(row=i, column=2, value=b).alignment = WRAP
    ws.column_dimensions["A"].width = 20
    ws.column_dimensions["B"].width = 100

    # ---------------- Settings ----------------
    st = wb.create_sheet("Settings")
    title(st, "SETTINGS — PROPOSAL, edit freely", "Weights must add to 100%.")
    header(st, 4, ["Weight", "Value"], [34, 14])
    weights = [("Observation", 0.40), ("Reliability", 0.25), ("Retention", 0.25), ("Admin", 0.10)]
    for i, (k, v) in enumerate(weights, 5):
        st.cell(row=i, column=1, value=k)
        st.cell(row=i, column=2, value=v).number_format = "0%"
    st["A9"], st["B9"] = "TOTAL (must be 100%)", "=SUM(B5:B8)"
    st["A9"].font = BOLD
    st["B9"].number_format = "0%"
    grid(st, 5, 9, 1, 2)

    header_row = 11
    for c, label in enumerate(["Tier", "Min score", "Bonus % of base pay"], 1):
        cell = st.cell(row=header_row, column=c, value=label)
        cell.fill, cell.font, cell.alignment, cell.border = BLACK, WHITE_B, CENTER, BOX
    st.column_dimensions["C"].width = 22
    tiers = [("Top bonus", 0.90, 0.15), ("Bonus", 0.80, 0.10), ("Coaching plan", 0.70, 0.0), ("Review", 0.0, 0.0)]
    for i, (t, mn, pct) in enumerate(tiers, 12):
        st.cell(row=i, column=1, value=t)
        st.cell(row=i, column=2, value=mn).number_format = "0%"
        st.cell(row=i, column=3, value=pct).number_format = "0%"
    grid(st, 12, 15, 1, 3)

    st["A17"], st["B17"] = "Bonus per new student active @30d (MXN)", 100
    st["A18"], st["B18"] = "At-risk alert after X days absent", 10
    st["B17"].number_format = '"$"#,##0'
    grid(st, 17, 18, 1, 2)

    for c, label in enumerate(["Coaches", "Level (L0-L3)", "Base pay / month (MXN)"], 1):
        cell = st.cell(row=20, column=c, value=label)
        cell.fill, cell.font, cell.alignment, cell.border = BLACK, WHITE_B, CENTER, BOX
    for i, name in enumerate(COACHES, 21):
        st.cell(row=i, column=1, value=name)
        st.cell(row=i, column=2, value="L3" if name == "Mario" else "L1")
        st.cell(row=i, column=3, value=0).number_format = '"$"#,##0'
    grid(st, 21, 30, 1, 3)

    st["E4"] = "Classes"
    st["E4"].fill, st["E4"].font = BLACK, WHITE_B
    st.column_dimensions["E"].width = 20
    for i, c in enumerate(CLASSES, 5):
        st.cell(row=i, column=5, value=c).border = BOX

    coach_list = "Settings!$A$21:$A$30"
    class_list = f"Settings!$E$5:$E${4 + len(CLASSES) + 5}"

    # ---------------- Class Log ----------------
    cl = wb.create_sheet("Class Log")
    title(cl, "CLASS LOG — 1 row per class, same night", "Month column fills itself.")
    cols = ["Date", "Class", "Coach", "Position (map)", "Week #", "# Students", "# New",
            "New / trial names", "Started on time Y/N", "Injury Y/N", "Injury note",
            "Logged same night Y/N", "Notes", "Month"]
    header(cl, 4, cols, [12, 16, 12, 18, 8, 10, 8, 26, 12, 10, 22, 12, 30, 10])
    first, last = 5, 4 + ROWS
    for r in range(first, last + 1):
        cl.cell(row=r, column=1).number_format = "yyyy-mm-dd"
        m = cl.cell(row=r, column=14, value=f'=IF(A{r}="","",TEXT(A{r},"yyyy-mm"))')
        m.fill = LIGHT
    dv_c = DataValidation(type="list", formula1=class_list, allow_blank=True)
    dv_k = DataValidation(type="list", formula1=coach_list, allow_blank=True)
    dv_w = DataValidation(type="whole", operator="between", formula1="1", formula2="4", allow_blank=True)
    for dv, col in [(dv_c, "B"), (dv_k, "C"), (dv_w, "E")]:
        cl.add_data_validation(dv)
        dv.add(f"{col}{first}:{col}{last}")
    yn_cl = DataValidation(type="list", formula1='"Y,N"', allow_blank=True)
    cl.add_data_validation(yn_cl)
    for col in ("I", "J", "L"):
        yn_cl.add(f"{col}{first}:{col}{last}")

    # ---------------- Observation Log ----------------
    ob = wb.create_sheet("Observation Log")
    title(ob, "OBSERVATION LOG — Head Coach, 1 class per coach per month", "Score each item 0 / 1 / 2. See Rubric tab.")
    ocols = ["Date", "Coach", "Class", "Observer"] + [f"{i+1}. {it[0]}" for i, it in enumerate(OBS_ITEMS)] + \
            ["Total /20", "Score %", "Month", "Top fix for next month"]
    header(ob, 4, ocols, [12, 12, 16, 12] + [11] * 10 + [9, 9, 10, 34])
    dv_s = DataValidation(type="whole", operator="between", formula1="0", formula2="2", allow_blank=True)
    dv_s.error, dv_s.errorTitle = "Score must be 0, 1 or 2", "Invalid score"
    ob.add_data_validation(dv_s)
    dv_s.add(f"E{first}:N{last}")
    dv_k2 = DataValidation(type="list", formula1=coach_list, allow_blank=True)
    dv_c2 = DataValidation(type="list", formula1=class_list, allow_blank=True)
    ob.add_data_validation(dv_k2)
    ob.add_data_validation(dv_c2)
    dv_k2.add(f"B{first}:B{last}")
    dv_c2.add(f"C{first}:C{last}")
    for r in range(first, last + 1):
        ob.cell(row=r, column=1).number_format = "yyyy-mm-dd"
        ob.cell(row=r, column=15, value=f'=IF(COUNT(E{r}:N{r})=0,"",SUM(E{r}:N{r}))').fill = LIGHT
        p = ob.cell(row=r, column=16, value=f'=IF(O{r}="","",O{r}/20)')
        p.number_format, p.fill = "0%", LIGHT
        ob.cell(row=r, column=17, value=f'=IF(A{r}="","",TEXT(A{r},"yyyy-mm"))').fill = LIGHT

    # ---------------- Rubric ----------------
    rb = wb.create_sheet("Rubric")
    title(rb, "OBSERVATION RUBRIC", "0 = not done · 1 = partly · 2 = Ronin standard")
    header(rb, 4, ["#", "Item", "0", "1", "2 (standard)"], [4, 22, 30, 30, 44])
    for i, (name, z, o, t) in enumerate(OBS_ITEMS, 5):
        for c, v in enumerate([i - 4, name, z, o, t], 1):
            cell = rb.cell(row=i, column=c, value=v)
            cell.alignment, cell.border = WRAP, BOX
    rb["A16"] = "Pass onboarding = 16/20 (80%)."
    rb["A16"].font = BOLD

    # ---------------- At-Risk ----------------
    ar = wb.create_sheet("At-Risk")
    title(ar, "AT-RISK STUDENTS", "Update 'Last class' weekly in the coach huddle. Status flags automatically.")
    header(ar, 4, ["Student", "Program", "Parent / phone", "Last class", "Days absent", "Status", "Assigned coach", "Texted (date)"],
           [24, 14, 22, 12, 11, 14, 14, 13])
    dv_k3 = DataValidation(type="list", formula1=coach_list, allow_blank=True)
    dv_c3 = DataValidation(type="list", formula1=class_list, allow_blank=True)
    ar.add_data_validation(dv_k3)
    ar.add_data_validation(dv_c3)
    dv_k3.add(f"G{first}:G{last}")
    dv_c3.add(f"B{first}:B{last}")
    for r in range(first, last + 1):
        ar.cell(row=r, column=4).number_format = "yyyy-mm-dd"
        ar.cell(row=r, column=8).number_format = "yyyy-mm-dd"
        ar.cell(row=r, column=5, value=f'=IF(D{r}="","",TODAY()-D{r})').fill = LIGHT
        ar.cell(row=r, column=6, value=f'=IF(E{r}="","",IF(E{r}>=Settings!$B$18,"TEXT THEM","OK"))').fill = LIGHT
    ar.conditional_formatting.add(
        f"A{first}:H{last}",
        FormulaRule(formula=[f'$F{first}="TEXT THEM"'], fill=GRAY, font=Font(bold=True)))

    # ---------------- Monthly KPIs ----------------
    kp = wb.create_sheet("Monthly KPIs")
    title(kp, "MONTHLY COACH KPIs", "Type: Month (yyyy-mm, e.g. 2026-12), Coach, Classes scheduled, New active @30d. Rest is automatic.")
    kcols = ["Month", "Coach", "Classes scheduled", "Classes taught", "On-time starts", "Avg students / class",
             "New students", "New active @30d", "Logs same night", "Observation %", "Reliability %",
             "Retention %", "Admin %", "OVERALL %", "Tier", "Base pay", "Bonus MXN"]
    header(kp, 4, kcols, [10, 12, 11, 10, 10, 11, 10, 10, 10, 12, 12, 11, 10, 11, 15, 11, 11])
    L = "'Class Log'!"
    O = "'Observation Log'!"
    for r in range(first, first + 60):
        crit = f'{L}$C:$C,$B{r},{L}$N:$N,$A{r}'
        f = {
            4: f'=IF(OR($A{r}="",$B{r}=""),"",COUNTIFS({crit}))',
            5: f'=IF(D{r}="","",COUNTIFS({crit},{L}$I:$I,"Y"))',
            6: f'=IF(OR(D{r}="",D{r}=0),"",ROUND(AVERAGEIFS({L}$F:$F,{crit}),1))',
            7: f'=IF(D{r}="","",SUMIFS({L}$G:$G,{crit}))',
            9: f'=IF(D{r}="","",COUNTIFS({crit},{L}$L:$L,"Y"))',
            10: f'=IF(D{r}="","",IFERROR(AVERAGEIFS({O}$P:$P,{O}$B:$B,$B{r},{O}$Q:$Q,$A{r}),""))',
            11: f'=IF(OR(D{r}="",C{r}="",C{r}=0),"",MIN(1,(D{r}/C{r}+IF(D{r}=0,0,E{r}/D{r}))/2))',
            12: f'=IF(OR(G{r}="",G{r}=0,H{r}=""),"",MIN(1,H{r}/G{r}))',
            13: f'=IF(OR(D{r}="",D{r}=0),"",I{r}/D{r})',
            # Weighted average over the parts that have data (missing part's weight is redistributed).
            14: (f'=IF(K{r}="","",(N(J{r})*Settings!$B$5+K{r}*Settings!$B$6+N(L{r})*Settings!$B$7+N(M{r})*Settings!$B$8)'
                 f'/(IF(J{r}="",0,Settings!$B$5)+Settings!$B$6+IF(L{r}="",0,Settings!$B$7)+IF(M{r}="",0,Settings!$B$8)))'),
            15: (f'=IF(N{r}="","",IF(N{r}>=Settings!$B$12,Settings!$A$12,IF(N{r}>=Settings!$B$13,Settings!$A$13,'
                 f'IF(N{r}>=Settings!$B$14,Settings!$A$14,Settings!$A$15))))'),
            16: f'=IF($B{r}="","",IFERROR(INDEX(Settings!$C$21:$C$30,MATCH($B{r},Settings!$A$21:$A$30,0)),0))',
            17: (f'=IF(O{r}="","",P{r}*IFERROR(INDEX(Settings!$C$12:$C$15,MATCH(O{r},Settings!$A$12:$A$15,0)),0)'
                 f'+N(H{r})*Settings!$B$17)'),
        }
        for c, formula in f.items():
            cell = kp.cell(row=r, column=c, value=formula)
            cell.fill = LIGHT
        for c in (10, 11, 12, 13, 14):
            kp.cell(row=r, column=c).number_format = "0%"
        for c in (16, 17):
            kp.cell(row=r, column=c).number_format = '"$"#,##0'
        kp.cell(row=r, column=14).font = BOLD
    dv_k4 = DataValidation(type="list", formula1=coach_list, allow_blank=True)
    kp.add_data_validation(dv_k4)
    dv_k4.add(f"B{first}:B{first + 59}")
    kp.conditional_formatting.add(
        f"N{first}:O{first + 59}",
        FormulaRule(formula=[f'AND($N{first}<>"",$N{first}<Settings!$B$14)'], fill=GRAY, font=Font(bold=True)))

    wb.move_sheet("Monthly KPIs", offset=-(len(wb.sheetnames) - 2))
    OUT.parent.mkdir(parents=True, exist_ok=True)
    wb.save(OUT)
    print(f"Saved {OUT}")


if __name__ == "__main__":
    build()
