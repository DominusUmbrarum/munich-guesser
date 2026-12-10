import assert from "node:assert/strict";
import test from "node:test";
import { EXAM_COUNT, buildExam, formatClock, gradeExam, remainingMs, shuffleOptions } from "./exam";
import { QUESTIONS } from "./questions";

test("Probeklausur: 50 verschiedene Fragen, Mischung aus echt und Übung", () => {
  const e = buildExam();
  assert.equal(e.length, EXAM_COUNT);
  assert.equal(new Set(e.map((q) => q.id)).size, EXAM_COUNT);
  assert.equal(e.filter((q) => q.kind === "exam").length, 30);
});

test("Optionen mischen erhält die richtige Antwort", () => {
  for (const q of QUESTIONS) {
    const s = shuffleOptions(q);
    assert.equal(s.opts[s.ans], q.opts[q.ans], q.id);
    assert.deepEqual([...s.opts].sort(), [...q.opts].sort());
  }
});

test("zwei Klausuren sind nie identisch", () => {
  const sig = (qs: ReturnType<typeof buildExam>) => qs.map((q) => `${q.id}:${q.opts.join("|")}`).join(",");
  const seen = new Set<string>();
  for (let i = 0; i < 20; i++) seen.add(sig(buildExam()));
  assert.equal(seen.size, 20);
});

test("Auswertung zählt richtig, falsch und offen", () => {
  const qs = buildExam(QUESTIONS, 4);
  const g = gradeExam(qs, [qs[0].ans, (qs[1].ans + 1) % qs[1].opts.length, null, qs[3].ans]);
  assert.deepEqual([g.correct, g.wrong, g.open, g.pct, g.passed], [2, 1, 1, 50, true]);
});

test("Timer", () => {
  assert.equal(remainingMs(1000, 400), 600);
  assert.equal(remainingMs(1000, 2000), 0);
  assert.equal(formatClock(3600_000), "60:00");
  assert.equal(formatClock(59_001), "01:00");
  assert.equal(formatClock(0), "00:00");
});

import { parseExamSave, type ExamSave } from "./exam";

test("gespeicherter Stand: gültig, Müll und abgelaufen", () => {
  const qs = buildExam(QUESTIONS, 5);
  const save: ExamSave = { v: 1, questions: qs, answers: [0, null, 1, null, null], i: 2, deadline: 5000 };
  assert.deepEqual(parseExamSave(JSON.stringify(save), 1000), save);
  assert.equal(parseExamSave(JSON.stringify(save), 5000), null);
  assert.equal(parseExamSave("{kaputt", 0), null);
  assert.equal(parseExamSave(null, 0), null);
  assert.equal(parseExamSave(JSON.stringify({ ...save, answers: [0] }), 0), null);
  assert.equal(parseExamSave(JSON.stringify({ ...save, answers: [99, null, null, null, null] }), 0), null);
  assert.equal(parseExamSave(JSON.stringify({ ...save, i: 9 }), 0), null);
});
