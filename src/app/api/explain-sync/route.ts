import { NextResponse } from "next/server";
import { WEEKS, parseCacheKey, type Week } from "@/lib/ai/prompts";
import { CARDS, DECK_BY_ID } from "@/lib/plan";
import { QUESTIONS } from "@/lib/questions";
import { cachePutMany } from "@/lib/server/aiCache";
import { loggedInUser, rateLimiter, sameOrigin } from "@/lib/server/guard";

export const runtime = "nodejs";
export const maxDuration = 30;

const BY_ID = new Map(QUESTIONS.map((q) => [q.id, q]));
const CARD_BY_ID = new Map(CARDS.map((c) => [c.id, c]));
const rateLimited = rateLimiter(10, 60_000);
const MAX_ENTRIES = 100;
const MAX_TEXT = 2_000;

const err = (message: string, status: number) => NextResponse.json({ error: message }, { status });

/**
 * Übernimmt Erklärungen aus dem Gerät-Cache (localStorage) in die Datenbank. Body: { entries: { key, text }[] }.
 * Der Client wird nicht vertraut: nur gültige Schlüssel zu existierenden Fragen/Karten, vorhandene Einträge
 * werden nie überschrieben (ignore-duplicates). Herkunft: model = "device".
 */
export async function POST(req: Request) {
  if (!sameOrigin(req)) return err("Nicht erlaubt.", 403);
  if (Number(req.headers.get("content-length") ?? 0) > 400_000) return err("Anfrage zu groß.", 413);
  const body = (await req.json().catch(() => null)) as { entries?: unknown } | null;
  if (!Array.isArray(body?.entries) || body.entries.length > MAX_ENTRIES) return err("Ungültige Anfrage.", 400);
  const uid = await loggedInUser(req);
  if (!uid) return err("Bitte neu anmelden.", 401);
  if (rateLimited(uid)) return err("Zu viele Anfragen. Bitte kurz warten.", 429);

  const rows: { key: string; kind: string; week: string; text: string; model: string }[] = [];
  for (const e of body.entries as { key?: unknown; text?: unknown }[]) {
    if (typeof e?.key !== "string" || typeof e.text !== "string") continue;
    const text = e.text.replace(/\*\*|__/g, "").trim();
    if (!text || text.length > MAX_TEXT) continue;
    const p = parseCacheKey(e.key);
    if (!p) continue;
    let week: Week | null = null;
    if (p.kind === "term") week = p.week;
    else if (p.kind === "why" || (p.kind === "detail" && p.qid)) {
      const q = BY_ID.get(p.qid!);
      if (!q || (p.kind === "why" && p.pick >= q.opts.length)) continue;
      week = WEEKS.includes(q.topic as Week) ? (q.topic as Week) : "g";
    } else {
      const c = CARD_BY_ID.get(p.kind === "card" ? p.cid : p.cid!);
      if (!c) continue;
      const d = DECK_BY_ID.get(c.deck);
      week = d && !d.guest ? (`w${d.week}` as Week) : "g";
    }
    rows.push({ key: e.key, kind: p.kind, week, text, model: "device" });
  }
  const ok = rows.length === 0 ? true : await cachePutMany(rows);
  return NextResponse.json({ ok, accepted: rows.length });
}
