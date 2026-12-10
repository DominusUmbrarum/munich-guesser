import html
import re
from difflib import SequenceMatcher


def norm(s: str) -> str:
    s = html.unescape(s).lower()
    return " ".join(re.sub(r"[^a-z0-9äöüß ]+", " ", s).split())


def opt_score(a: list[str], b: list[str]) -> float:
    """Anteil der Optionen von a, die in b (Reihenfolge egal) fast gleich vorkommen; Mittel der besten Quoten."""
    na, nb = [norm(x) for x in a], [norm(x) for x in b]
    best = [max((SequenceMatcher(None, x, y).ratio() for y in nb), default=0) for x in na]
    return sum(best) / len(best)


def stem_score(a: str, b: str) -> float:
    return SequenceMatcher(None, norm(a), norm(b)).ratio()


def best_match(f: dict, existing: list[dict]):
    """(Gesamtwert, Treffer) – Optionen zählen doppelt, weil Fragestämme in der App teils gekürzt sind."""
    best = (0.0, None)
    for e in existing:
        o = opt_score(f["opts"], e["opts"])
        if o < 0.5:
            continue
        sc = (2 * o + stem_score(f["q"], e["q"])) / 3
        if sc > best[0]:
            best = (sc, e)
    return best
