// Markiert Glossar-Begriffe in Karten-HTML (ganze Wörter, Groß-/Kleinschreibung egal). Reine Funktion, testbar.

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const attr = (s: string) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");

/** Ein Regex für alle Begriffe, längste zuerst (damit „affordable loss“ vor „loss“ greift). */
export function termRegex(terms: string[]): RegExp | null {
  const list = [...new Set(terms.map((t) => t.trim()).filter((t) => t.length > 2))].sort((a, b) => b.length - a.length);
  if (!list.length) return null;
  return new RegExp(`(?<![\\p{L}\\p{N}])(${list.map((t) => esc(t).replace(/\s+/g, "\\s+")).join("|")})(?![\\p{L}\\p{N}])`, "giu");
}

/**
 * Umschließt in den Textstücken des HTML (nicht in Tags) jedes erste Vorkommen eines Begriffs mit
 * <button class="gl-term" data-term="…">. Weitere Vorkommen bleiben unmarkiert, damit die Karte ruhig bleibt.
 */
export function highlightTerms(html: string, re: RegExp | null): string {
  if (!re) return html;
  const seen = new Set<string>();
  return html
    .split(/(<[^>]+>)/g)
    .map((part) =>
      part.startsWith("<")
        ? part
        : part.replace(re, (m) => {
            const k = m.toLowerCase().replace(/\s+/g, " ");
            if (seen.has(k)) return m;
            seen.add(k);
            return `<button type="button" class="gl-term" data-ai data-term="${attr(m.replace(/\s+/g, " "))}">${m}</button>`;
          }),
    )
    .join("");
}
