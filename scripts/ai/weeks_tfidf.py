"""Vorläufige Wochenzuordnung der neuen Fragen OHNE API: TF-IDF-Ähnlichkeit zu den Vorlesungstranskripten.

Aufruf: python3 -I scripts/ai/weeks_tfidf.py   (danach: python3 -I scripts/parse_neue_fragen.py)
Wird durch scripts/ai/assign-weeks.ts (Embeddings zu den Spickzetteln) ersetzt, sobald die Spickzettel existieren.
"""
import json
import math
import os
import re
from collections import Counter

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
MAT = os.path.join(ROOT, "data", "material")
OUT = os.path.join(ROOT, "src", "lib", "ai", "neu-weeks.json")
STOP = set("the a an of and or to in is are be for on that this with as it by not what which from at its can their they you we our your more most than also has have was were will would should could about into when there these those other such all any each how why who".split())


def tokens(s: str) -> list[str]:
    return [w for w in re.findall(r"[a-z][a-z\-]{2,}", s.lower()) if w not in STOP]


def week_of(name: str) -> str:
    m = re.match(r"W(\d)", name)
    return f"w{m.group(1)}" if m else "g"


def main():
    docs: dict[str, Counter] = {}
    for f in sorted(os.listdir(MAT)):
        if f.startswith("Entrepreneurship_Summary"):
            continue
        docs.setdefault(week_of(f), Counter()).update(tokens(open(os.path.join(MAT, f), encoding="utf-8").read()))
    n = len(docs)
    df = Counter(w for c in docs.values() for w in c)
    idf = {w: math.log(n / d) + 0.1 for w, d in df.items()}

    def vec(c: Counter) -> dict[str, float]:
        v = {w: (1 + math.log(k)) * idf.get(w, 0) for w, k in c.items()}
        norm = math.sqrt(sum(x * x for x in v.values())) or 1
        return {w: x / norm for w, x in v.items()}

    dv = {k: vec(c) for k, c in docs.items()}
    qs = json.load(open(os.path.join(ROOT, "src", "lib", "neu.json"), encoding="utf-8"))
    weeks = {}
    for q in qs:
        qv = vec(Counter(tokens(q["q"] + " " + " ".join(q["opts"]) + " " + q.get("why", ""))))
        score = {k: sum(x * d.get(w, 0) for w, x in qv.items()) for k, d in dv.items()}
        weeks[q["id"]] = max(score, key=score.get)
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    json.dump({"method": "tfidf (vorläufig, ohne API)", "weeks": weeks}, open(OUT, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print(Counter(weeks.values()))


if __name__ == "__main__":
    main()
