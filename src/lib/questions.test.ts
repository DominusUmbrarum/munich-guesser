import assert from "node:assert/strict";
import test from "node:test";
import { NEU_SUBS, QUESTIONS, TOPICS, buildQuiz, matching, type QuizConfig } from "./questions";

const base: QuizConfig = { mode: "random", kinds: ["exam", "practice", "alt", "feeb"], topics: [], focus: "all", count: 0 };

test("alle Fragen sind gültig", () => {
  assert.equal(QUESTIONS.length, 606 + 183);
  for (const q of QUESTIONS) {
    assert.ok(q.opts.length >= 2 && q.ans < q.opts.length, q.id);
    assert.ok(TOPICS.some((t) => t.id === q.topic), q.id);
  }
  assert.equal(new Set(QUESTIONS.map((q) => q.id)).size, QUESTIONS.length);
});

test("Fragenart filtert", () => {
  assert.equal(matching({ ...base, kinds: ["exam"] }, {}).length, 146);
  assert.equal(matching({ ...base, kinds: ["practice"] }, {}).length, 390);
  assert.equal(matching({ ...base, kinds: ["feeb"] }, {}).length, 23);
  assert.equal(matching({ ...base, kinds: ["alt"] }, {}).length, 47);
  assert.equal(matching(base, {}).length, 606);
});

test("Themen-Modus filtert nach Woche", () => {
  const w2 = matching({ ...base, mode: "topic", topics: ["w2"] }, {});
  assert.ok(w2.every((q) => q.topic === "w2"));
  assert.equal(w2.length, 86);
  assert.equal(matching({ ...base, mode: "topic", topics: ["w2"], kinds: ["exam"] }, {}).length, 38);
  assert.equal(matching({ ...base, mode: "topic", topics: [] }, {}).length, 0);
});

test("Zufall ignoriert Themen, Anzahl wird begrenzt, keine Duplikate", () => {
  const r = buildQuiz({ ...base, topics: ["w1"], count: 20 }, {});
  assert.equal(r.length, 20);
  assert.equal(new Set(r.map((q) => q.id)).size, 20);
  assert.ok(new Set(r.map((q) => q.topic)).size > 1);
});

test("Alle mischt die Fragenarten gleichmäßig", () => {
  const r = buildQuiz({ ...base, count: 20 }, {});
  for (const k of ["exam", "practice", "alt", "feeb"]) assert.equal(r.filter((q) => q.kind === k).length, 5);
  assert.ok(buildQuiz({ ...base, kinds: ["feeb"], count: 0 }, {}).every((q) => q.kind === "feeb"));
  assert.equal(buildQuiz({ ...base, kinds: ["exam"], count: 0 }, {}).length, 146);
});

test("Ungelöste: zuletzt richtig beantwortete fallen raus", () => {
  const some = QUESTIONS.slice(0, 5);
  const stats = Object.fromEntries(some.map((q, i) => [q.id, { ok: 1, bad: 0, last: i < 3, updated: 1 }]));
  assert.equal(matching({ ...base, focus: "open" }, stats).length, 606 - 3);
});

test("FEEB: Ids eindeutig, Kapitel 5, 6 und 15 fehlen, keine Dublette zu vorhandenen Fragen", () => {
  const feeb = QUESTIONS.filter((q) => q.kind === "feeb");
  const nums = feeb.map((q) => Number(q.id.slice(1)));
  assert.ok(nums.every((n) => !(n >= 86 && n <= 108) && n < 230)); // Scheitern/Überzeugen (86–108), Business Ethics (ab 230)
  // Nicht behandelter Stoff: Startup-Definition, Manager-Haltungen, Pitch, Baron, SMART-Ziele, Leadership, internationales Marketing/FDI
  const gone = [1, 8, 9, 21, 22, 36, 43, 83, 84, 85, 154, 155, 156, 157, 158, 159, 160, 161, 162, 163, 164, 165, 166, 167, 208, 209, 210, 212, 213, 215, 216, 217, 218, 219, 220, 221, 222, 223];
  assert.ok(gone.every((n) => !nums.includes(n)));
  const norm = (s: string) => s.toLowerCase().replace(/&#x27;|&quot;|&amp;/g, "").replace(/[^a-z0-9]+/g, " ").trim();
  const have = new Set(QUESTIONS.filter((q) => q.kind !== "feeb").map((q) => norm(q.q) + "|" + q.opts.map(norm).sort().join("|")));
  for (const q of feeb) assert.ok(!have.has(norm(q.q) + "|" + q.opts.map(norm).sort().join("|")), q.id);
});

test("Fragenarten lassen sich kombinieren", () => {
  const r = matching({ ...base, kinds: ["alt", "feeb"] }, {});
  assert.equal(r.length, 47 + 23);
  assert.ok(r.every((x) => x.kind === "alt" || x.kind === "feeb"));
  const b = buildQuiz({ ...base, kinds: ["alt", "feeb"], count: 10 }, {});
  assert.equal(b.filter((x) => x.kind === "alt").length, 5);
  assert.equal(b.filter((x) => x.kind === "feeb").length, 5);
});

test("keine Gast-Fragen zu Vorträgen, die wir nicht hatten", () => {
  const ok = ["Streavent", "Medea", "FarmInsect", "Hyperloop", "Einklang", "Venture Capital", "RideBee", "Orbem"];
  for (const q of QUESTIONS.filter((x) => x.kind === "alt" && x.topic === "g")) assert.ok(ok.some((n) => q.sub.includes(n)), q.id);
});

test("Neue Altklausurfragen: 183 Fragen, nach Klausur unterteilt, Labels und Sicherheit", () => {
  const neu = QUESTIONS.filter((q) => q.kind === "neu");
  assert.equal(neu.length, 183);
  assert.equal(matching({ ...base, kinds: ["neu"] }, {}).length, 183);
  assert.equal(NEU_SUBS.length, 11);
  assert.ok(NEU_SUBS.every((s) => neu.some((q) => q.sub === s)));
  const ws15 = matching({ ...base, kinds: ["neu"], subs: ["Übungsklausur WS 15/16 · Prof. Patzelt"] }, {});
  assert.equal(ws15.length, 50);
  assert.ok(ws15.every((q) => q.sub === "Übungsklausur WS 15/16 · Prof. Patzelt"));
  // Klausur-Filter wirkt nur auf die neuen Fragen
  assert.equal(matching({ ...base, kinds: ["neu", "feeb"], subs: [NEU_SUBS[0]] }, {}).length, 44 + 23);
  // Teil B: Sicherheitsangabe von Claude
  const b = neu.filter((q) => q.sub.includes("Teil B"));
  assert.equal(b.length, 23);
  assert.deepEqual(
    ["sicher", "ziemlich sicher", "unsicher"].map((c) => b.filter((q) => q.conf === c).length),
    [13, 6, 4],
  );
  // keine Lösung vorhanden: nach bestem Wissen gewählt, als nicht offiziell gekennzeichnet
  const guess = neu.filter((q) => q.conf === "geschätzt");
  assert.equal(guess.length, 5);
  assert.ok(guess.every((q) => q.hints?.some((h) => h.includes("Keine offizielle Lösung")) && !q.opts.some((o) => o.includes("Keine Lösung"))));
  assert.equal(neu.filter((q) => q.hints?.some((h) => h.startsWith("Variante"))).length, 29);
});
