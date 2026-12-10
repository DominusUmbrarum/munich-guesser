#!/usr/bin/env python3
"""Baut src/lib/feeb.json aus der FEEB-Fragensammlung (Fragen-PDF + Lösungs-PDF).
Aufruf: python3 scripts/build-feeb.py <Fragen.pdf> <Loesungen.pdf>
Ausgeschlossen: Kap. 5 (Scheitern & Trauer), 6 (Überzeugen & Verhandeln), 15 (Business Ethics).
Gestrichen: Fragen, die es in src/lib/questions.json schon gibt (Optionen + richtige Antwort ähnlich)."""
import html
import json
import sys
from difflib import SequenceMatcher
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import feeb_dedupe as d
import feeb_parse as p

ROOT = Path(__file__).resolve().parent.parent
EXCLUDED = {5, 6, 15}
TOPIC = {1: "w1", 2: "w1", 3: "w2", 4: "w2", 7: "w3", 8: "w4", 9: "w5", 10: "w5", 11: "w5", 12: "w6", 13: "w6", 14: "w7"}
# von Hand geprüft: gleiche Frage wie in der App, nur anders formuliert (Wert zu niedrig für die Regel)
MANUAL_DUP = {186, 228}
EXPECTED_PER_CHAPTER = {1: 9, 2: 19, 3: 27, 4: 30, 5: 6, 6: 17, 7: 13, 8: 14, 9: 18, 10: 14, 11: 5, 12: 18, 13: 33, 14: 6, 15: 49}


def esc(s: str) -> str:
    return html.escape(s, quote=True)  # die App rendert Fragen als HTML (wie in questions.json)


def main(qpdf: str, spdf: str) -> None:
    qs, _ = p.parse_questions(qpdf)
    sol = p.parse_solutions(spdf)
    assert [q["n"] for q in qs] == list(range(1, 279)), "Nummern nicht lückenlos"
    for ch, n in EXPECTED_PER_CHAPTER.items():
        assert sum(q["ch"] == ch for q in qs) == n, f"Kapitel {ch}: Anzahl stimmt nicht"
    existing = json.loads((ROOT / "src/lib/questions.json").read_text())
    out, dupes, skipped = [], [], 0
    for f in qs:
        if f["ch"] in EXCLUDED:
            skipped += 1
            continue
        assert 2 <= len(f["opts"]) <= 4 and f["n"] in sol, f["n"]
        s = sol[f["n"]]
        assert s["ans"] < len(f["opts"]), f["n"]
        score, e = d.best_match(f, existing)
        corr = SequenceMatcher(None, d.norm(f["opts"][s["ans"]]), d.norm(e["opts"][e["ans"]])).ratio() if e else 0
        if f["n"] in MANUAL_DUP or score >= 0.9 or (score >= 0.6 and corr >= 0.7):
            dupes.append((f["n"], round(score, 2), e["id"]))
            continue
        src = f"FEEB Nr. {f['n']} · {f['quelle']}"
        if s["origin"] == "eigene":
            src += " (Lösung ausgearbeitet, kein offizieller Schlüssel)"
        out.append({"id": f"f{f['n']}", "kind": "feeb", "topic": TOPIC[f["ch"]], "sub": "", "q": esc(f["q"]), "opts": [esc(o) for o in f["opts"]], "ans": s["ans"], "why": esc(s["hint"]), "src": src})
    (ROOT / "src/lib/feeb.json").write_text(json.dumps(out, ensure_ascii=False, indent=1) + "\n")
    print(f"gesamt 278 · ausgeschlossene Kapitel {skipped} · schon vorhanden {len(dupes)} · übernommen {len(out)}")
    print("Dubletten (Nr, Wert, vorhandene id):", dupes)


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
