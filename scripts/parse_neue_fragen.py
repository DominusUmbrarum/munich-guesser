"""Parst data/fehlende_fragen.txt in src/lib/neu.json (Fragenart „Neue Altklausurfragen“, kind = "neu").

Aufruf: python3 -I scripts/parse_neue_fragen.py

- Unterkategorie (`sub`) = der „=== … ===“-Abschnitt (nach Klausur sortiert), Teil B = eigene Unterkategorie.
- `hints` = Labels für die Karte: Zeile „Hinweis: …“ (z. B. „(Variante)“) und ggf. „keine offizielle Lösung“.
- `conf`  = wie belastbar die Lösung ist: sicher / ziemlich sicher / unsicher (Angabe von Claude),
            geschätzt (keine Lösung vorhanden, nach bestem Wissen gewählt), inoffiziell (nicht offizieller Schlüssel).
- `topic` = Vorlesungswoche aus src/lib/ai/neu-weeks.json (per Skript bestimmt), Gast-Abschnitte immer „g“.
Bricht ab, wenn nicht genau 183 Fragen herauskommen.
"""
import json
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, "data", "fehlende_fragen.txt")
OUT = os.path.join(ROOT, "src", "lib", "neu.json")
WEEKS = os.path.join(ROOT, "src", "lib", "ai", "neu-weeks.json")
EXPECTED = 183
TEIL_B = "Übungsklausur WS 15/16 · ohne Schlüssel (Teil B)"
GUEST_SECTIONS = ("Gastvorträge", "WS 2021/22")  # Abschnitte, die nur Gastvorträge abfragen

NO_KEY_NOTE = (
    "Keine offizielle Lösung vorhanden: Antwort wurde nach bestem Wissen gewählt "
    "(der Gastvortrag ist nicht im Kursmaterial)."
)
# Fragen mit „Lösung: keine vorhanden“: (Abschnitt, Nummer) -> (Buchstabe, Begründung).
# Die Gastvorträge aus WS 21/22 kommen im Kursmaterial (Transkripte 2026, Zusammenfassung) nicht vor,
# daher Wahl über die Fragelogik und öffentlich bekannte Fakten zu den Start-ups.
NO_KEY = {
    ("WS 2021/22 · Prof. Patzelt", 1): ("d", "a) und c) sind beide Ziele, die GOOD CROP nennt (lecker und gesund/nachhaltig essen); bei so einer Konstruktion ist „All of the named goals“ fast immer gemeint."),
    ("WS 2021/22 · Prof. Patzelt", 2): ("d", "Tinus entstand aus einem konkreten Problem (Tinnitus, Schlafprobleme), also eher Market Pull als Technology Push; a) bis c) klingen nach typischen Aussagen aus dem Vortrag."),
    ("WS 2021/22 · Prof. Patzelt", 4): ("a", "Presize misst Körpermaße per Smartphone-Video, um die richtige Größe zu empfehlen: Ziel ist, die hohen Retourenquoten im Mode-Onlinehandel zu senken."),
    ("WS 2021/22 · Prof. Patzelt", 5): ("b", "a), c) und d) beschreiben konkrete, zueinander passende Überlegungen zu Kundengruppen und Erlösmodellen; die pauschale Aussage b) ist am ehesten die falsche. Unsicher."),
    ("WS 2021/22 · Prof. Patzelt", 6): ("d", "Widerspricht c): Presize suchte gezielt weitere Anwendungsfälle, war also nicht von Anfang an nur auf Mode festgelegt."),
}


def conf_of(src: str, no_key: bool) -> str | None:
    if no_key:
        return "geschätzt"
    m = re.search(r"Lösung von Claude, (ziemlich sicher|unsicher|sicher)", src)
    if m:
        return m.group(1)
    if "meine Lösung, unsicher" in src:
        return "unsicher"
    if "offizielle Lösung" in src and "inoffiziell" not in src:
        return None
    if "meine Lösung" in src or "Lösungsschlüssel der Studierenden" in src:
        return "inoffiziell"
    return None


def parse(text: str) -> list[dict]:
    qs: list[dict] = []
    section = None
    cur = None

    def flush():
        nonlocal cur
        if cur:
            qs.append(cur)
        cur = None

    for raw in text.split("\n"):
        line = raw.rstrip()
        if line.startswith("# TEIL B"):
            flush()
            section = TEIL_B
            continue
        m = re.match(r"^=== (.+?) \(\d+\) ===$", line)
        if m:
            flush()
            section = m.group(1)
            continue
        if line.startswith("#"):
            continue
        m = re.match(r"^(\d+)\. (\S.*)$", line)
        if m and section:
            flush()
            cur = {"section": section, "num": int(m.group(1)), "q": m.group(2), "opts": [], "ans": None, "fields": {}}
            continue
        if not cur:
            continue
        m = re.match(r"^\s+(✔\s+)?([a-e])\) (.*)$", line)
        if m and not cur["fields"]:
            opt = re.sub(r"\s*Keine Lösung vorhanden \(.*?\)\.?\s*$", "", m.group(3)).strip()
            if m.group(1):
                cur["ans"] = len(cur["opts"])
            cur["opts"].append(opt)
            continue
        m = re.match(r"^\s+(Lösung|Erklärung|Hinweis|Quelle): (.*)$", line)
        if m:
            cur["fields"][m.group(1)] = m.group(2).strip()
            cur["_last"] = m.group(1)
            continue
        if line.strip():  # Fortsetzungszeile
            if cur["fields"]:
                k = cur["_last"]
                cur["fields"][k] += " " + line.strip()
            elif cur["opts"]:
                cur["opts"][-1] += " " + line.strip()
            else:
                cur["q"] += " " + line.strip()
    flush()
    return qs


def build(text: str, weeks: dict[str, str]) -> list[dict]:
    out = []
    for i, r in enumerate(parse(text), 1):
        f = r["fields"]
        qid = f"n{i:03d}"
        sol = f.get("Lösung", "")
        no_key = sol.startswith("keine vorhanden")
        hints = []
        if f.get("Hinweis"):
            h = f["Hinweis"]
            hints.append("Variante: ähnliche Frage mit anderen Antwortoptionen schon im Fragenpool" if "(Variante)" in h else h)
        why = f.get("Erklärung", "")
        if no_key:
            letter, reason = NO_KEY[(r["section"], r["num"])]
            ans = "abcde".index(letter)
            hints.insert(0, NO_KEY_NOTE)
            why = reason
        else:
            m = re.match(r"([a-e])\)", sol)
            assert m, (qid, sol)
            ans = "abcde".index(m.group(1))
            assert r["ans"] is None or r["ans"] == ans, (qid, "✔ und Lösung passen nicht", r["ans"], ans)
        assert 2 <= len(r["opts"]) <= 5 and ans < len(r["opts"]), (qid, r["opts"])
        guest = any(g in r["section"] for g in GUEST_SECTIONS)
        q = {
            "id": qid,
            "kind": "neu",
            "topic": "g" if guest else weeks.get(qid, "w1"),
            "sub": r["section"],
            "q": r["q"],
            "opts": r["opts"],
            "ans": ans,
            "why": why,
            "src": f.get("Quelle", ""),
        }
        if hints:
            q["hints"] = hints
        c = conf_of(q["src"], no_key)
        if c:
            q["conf"] = c
        out.append(q)
    return out


def main():
    text = open(SRC, encoding="utf-8").read()
    weeks = json.load(open(WEEKS, encoding="utf-8"))["weeks"] if os.path.exists(WEEKS) else {}
    qs = build(text, weeks)
    if len(qs) != EXPECTED:
        sys.exit(f"Fehler: {len(qs)} Fragen statt {EXPECTED}")
    json.dump(qs, open(OUT, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    by = {}
    for q in qs:
        by[q["sub"]] = by.get(q["sub"], 0) + 1
    for k, v in by.items():
        print(f"{v:4d}  {k}")
    print(len(qs), "Fragen ->", os.path.relpath(OUT, ROOT))


if __name__ == "__main__":
    main()
