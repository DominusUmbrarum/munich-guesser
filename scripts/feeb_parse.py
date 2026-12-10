"""Parst die FEEB-Fragensammlung und die Lösungs-PDF (beide per pdftotext) in eine Liste von Fragen."""
import re
import subprocess


def text(pdf: str) -> list[str]:
    out = subprocess.run(["pdftotext", "-layout", pdf, "-"], capture_output=True, text=True, check=True).stdout
    return out.replace("\f", "\n").split("\n")


def parse_questions(pdf: str):
    lines = text(pdf)
    qs, chapters = [], {}
    cur_ch, expect, q, opt = 0, 1, None, None

    def flush():
        nonlocal q
        if q:
            q["q"] = " ".join(q["q"].split())
            q["opts"] = [" ".join(o.split()) for o in q["opts"]]
            qs.append(q)
        q = None

    for raw in lines:
        l = raw.rstrip()
        if not l.strip() or l.strip().startswith(("Fragensammlung FEEB", "Teil A", "Teil B")):
            continue
        m = re.match(r"^\s{1,2}(\d{1,3})\.\s+(\S.*)$", l)
        if m and int(m.group(1)) == expect and cur_ch > 0:
            flush()
            q = {"n": expect, "ch": cur_ch, "q": m.group(2), "opts": [], "quelle": ""}
            opt = None
            expect += 1
            continue
        if m and int(m.group(1)) == cur_ch + 1 and int(m.group(1)) <= 15 and (q is None or q["quelle"]):
            flush()
            cur_ch = int(m.group(1))
            chapters[cur_ch] = m.group(2).strip()
            opt = None
            continue
        if q is None:
            if cur_ch and cur_ch in chapters and l.startswith("    ") and not re.match(r"^\s+[a-d]\)", l):
                chapters[cur_ch] += " " + l.strip()  # Überschrift über zwei Zeilen
            continue
        s = l.strip()
        mq = re.match(r"^Quelle:\s*(.*)$", s)
        if mq:
            q["quelle"] = mq.group(1)
            opt = None
            continue
        mo = re.match(r"^([a-d])\)\s+(.*)$", s)
        if mo and len(q["opts"]) == "abcd".index(mo.group(1)):
            q["opts"].append(mo.group(2))
            opt = len(q["opts"]) - 1
            continue
        if opt is not None:
            q["opts"][opt] += " " + s
        else:
            q["q"] += " " + s
    flush()
    return qs, chapters


def parse_solutions(pdf: str):
    lines = text(pdf)
    sol, last, col = {}, None, 0
    for l in lines:
        m = re.match(r"^\s*(\d{1,3})\s+([a-d])\)\s+.*?\s{2,}(offiziell|eigene)\b(.*)$", l)
        if m:
            n = int(m.group(1))
            col = l.index(m.group(3))
            sol[n] = {"ans": "abcd".index(m.group(2)), "origin": m.group(3), "hint": m.group(4).strip()}
            last = n
            continue
        if last is not None and len(l) > col + 10 and l[: col + 10].strip() == "":
            sol[last]["hint"] = (sol[last]["hint"] + " " + l.strip()).strip()
        elif l.strip() and not re.match(r"^\s*(Nr\.|Lösungen FEEB|\d+\. |Teil )", l):
            pass
    return sol
