import assert from "node:assert/strict";
import { test } from "node:test";
import { activityText, isLive, nudge, rank, visibleRows, type LbRow } from "./leaderboard";

const NOW = Date.parse("2026-12-10T12:00:00Z");
const min = (m: number) => new Date(NOW - m * 60_000).toISOString();
const row = (o: Partial<LbRow>): LbRow => ({
  username: "x",
  is_me: false,
  hidden: false,
  reviews_today: 0,
  reviews_total: 0,
  streak: 0,
  cards_started: 0,
  cards_seen_today: 0,
  last_active: null,
  last_kind: null,
  ...o,
});

test("rank: sortiert, teilt Ränge bei Gleichstand, Nullen ohne Rang", () => {
  const r = rank(
    [row({ username: "c" }), row({ username: "a", reviews_today: 5, reviews_total: 9 }), row({ username: "b", reviews_today: 5, reviews_total: 9 }), row({ username: "d", reviews_today: 2 })],
    "today",
  );
  assert.deepEqual(r.map((x) => [x.username, x.rank]), [["a", 1], ["b", 1], ["d", 3], ["c", null]]);
});

test("rank: Gesamt zählt alle Antworten", () => {
  const r = rank([row({ username: "a", reviews_today: 9, reviews_total: 10 }), row({ username: "b", reviews_total: 50 })], "total");
  assert.equal(r[0].username, "b");
});

test("isLive / activityText", () => {
  assert.equal(isLive(row({ last_active: min(2) }), NOW), true);
  assert.equal(isLive(row({ last_active: min(6) }), NOW), false);
  assert.equal(activityText(row({ last_active: min(1), last_kind: "quiz" }), NOW), "löst gerade Prüfungsfragen");
  assert.equal(activityText(row({ last_active: min(1), last_kind: "card" }), NOW), "lernt gerade Karten");
  assert.equal(activityText(row({ last_active: min(90) }), NOW), "zuletzt vor 1 Std.");
  assert.equal(activityText(row({}), NOW), "noch nicht gestartet");
});

test("visibleRows: eigene Zeile bleibt sichtbar", () => {
  const ranked = rank(Array.from({ length: 8 }, (_, i) => row({ username: `u${i}`, reviews_today: 20 - i, is_me: i === 7 })), "today");
  const v = visibleRows(ranked, 5, false);
  assert.equal(v.rows.length, 5);
  assert.ok(v.rows.some((x) => x.is_me));
  assert.equal(v.hidden, 3);
  assert.equal(visibleRows(ranked, 5, true).rows.length, 8);
});

test("nudge", () => {
  const me = row({ is_me: true, username: "ich", reviews_today: 3 });
  assert.match(nudge([me, row({ username: "a", reviews_today: 1 })], NOW)!, /führst/);
  assert.match(nudge([me, row({ username: "a", reviews_today: 5 })], NOW)!, /Nur noch 2 Antworten/);
  assert.match(nudge([row({ is_me: true }), row({ username: "a", last_active: min(1) })], NOW)!, /a lernt gerade/);
  assert.match(nudge([row({ is_me: true })], NOW)!, /Noch niemand/);
});
