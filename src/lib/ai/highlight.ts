// Markiert Glossar-Begriffe in Karten-HTML (ganze Wörter, Groß-/Kleinschreibung egal). Reine Funktion, testbar.

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const attr = (s: string) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");

/** Ein Regex für alle Begriffe, längste zuerst (damit „affordable loss“ vor „loss“ greift). */
export function termRegex(terms: string[]): RegExp | null {
  const list = [...new Set(terms.map((t) => t.trim()).filter((t) => t.length > 2))].sort((a, b) => b.length - a.length);
  if (!list.length) return null;
  return new RegExp(`(?<![\\p{L}\\p{N}])(${list.map((t) => esc(t).replace(/\s+/g, "\\s+")).join("|")})(?![\\p{L}\\p{N}])`, "giu");
}

const ENT: Record<string, string> = { "&amp;": "&", "&lt;": "<", "&gt;": ">", "&quot;": '"', "&#x27;": "'", "&#39;": "'", "&nbsp;": " " };
const decode = (s: string) => s.replace(/&(amp|lt|gt|quot|#x27|#39|nbsp);/g, (m) => ENT[m] ?? m);
const MAX_WORDS = 6;
const MAX_CHARS = 60;

/** Begriff aus einem fett markierten Textstück; null, wenn es kein kurzer Begriff ist (z. B. ein ganzer Satz). */
export function boldTerm(inner: string): string | null {
  const t = decode(inner).replace(/\s+/g, " ").trim().replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N})]+$/gu, "");
  if (t.length < 3 || t.length > MAX_CHARS || t.split(" ").length > MAX_WORDS) return null;
  return t;
}

const button = (term: string, inner: string) => `<button type="button" class="gl-term" data-ai data-term="${attr(term)}">${inner}</button>`;

/**
 * Macht die markierten Begriffe klickbar:
 * - fett gedruckte kurze Begriffe (<b>…</b>, so wie sie auf der Karte hervorgehoben sind), jedes Vorkommen;
 * - Glossar-Begriffe im übrigen Text, nur das erste Vorkommen, damit die Karte ruhig bleibt.
 * Klickbar ist jeweils ein <button class="gl-term" data-term="…">.
 */
export function highlightTerms(html: string, re: RegExp | null, opts: { bold?: boolean } = {}): string {
  const bold = opts.bold ?? true;
  const seen = new Set<string>();
  // 1) fette Begriffe: <b>Text ohne weitere Tags</b>
  let out = bold
    ? html.replace(/<(b|strong)>([^<]+)<\/\1>/gi, (m, tag: string, inner: string) => {
        const t = boldTerm(inner);
        if (!t) return m;
        seen.add(t.toLowerCase());
        return `<${tag}>${button(t, inner)}</${tag}>`;
      })
    : html;
  // 2) Glossar-Begriffe in den übrigen Textstücken (nicht in Tags und nicht in schon klickbaren Begriffen)
  if (!re) return out;
  let inButton = false;
  out = out
    .split(/(<[^>]+>)/g)
    .map((part) => {
      if (part.startsWith("<")) {
        if (/^<button\b[^>]*gl-term/.test(part)) inButton = true;
        else if (/^<\/button>/i.test(part)) inButton = false;
        return part;
      }
      if (inButton) return part;
      return part.replace(re, (m) => {
        const k = m.toLowerCase().replace(/\s+/g, " ");
        if (seen.has(k)) return m;
        seen.add(k);
        return button(m.replace(/\s+/g, " "), m);
      });
    })
    .join("");
  return out;
}
