import assert from "node:assert/strict";
import { test } from "node:test";
import { CARDS, PLAN, dayOfCard } from "./plan";

test("jede Karte gehört genau zu einem Lerntag mit Farbe", () => {
  for (const c of CARDS) {
    const d = dayOfCard(c.id);
    assert.ok(d, c.id);
    assert.ok(d.newCards > 0 && d.color.startsWith("#"));
  }
});

test("Tagesbereiche schließen lückenlos aneinander an", () => {
  const days = PLAN.filter((p) => p.newCards > 0);
  assert.equal(days[0].from, 0);
  for (let i = 1; i < days.length; i++) assert.equal(days[i].from, days[i - 1].to);
  assert.equal(days[days.length - 1].to, CARDS.length);
  for (let i = 1; i < days.length; i++) assert.notEqual(days[i].color, days[i - 1].color); // benachbarte Tage haben verschiedene Farben
});

import { DEFAULT_PLAN_CONFIG, NEW_CUTOFF_DAYS, applyPlanConfig, buildPlan, deckRange, newDaysFrom, normalizeConfig, plannedNewUntil, shiftDay, type PlanConfig } from "./plan";
import { DECKS } from "./plan";
import { EXAM_DAY, daysUntilExam } from "./srs";
import fixture from "./plan.default.fixture.json";

const cfg = (p: Partial<PlanConfig>): PlanConfig => ({ ...DEFAULT_PLAN_CONFIG, ...p });
const newDays = (plan: ReturnType<typeof buildPlan>) => plan.filter((p) => p.newCards > 0);

test("Standard-Config ergibt exakt den bisherigen Plan (Altnutzer merken nichts)", () => {
  assert.deepEqual(JSON.parse(JSON.stringify(buildPlan())), fixture);
  assert.deepEqual(JSON.parse(JSON.stringify(buildPlan(DEFAULT_PLAN_CONFIG, "2026-12-01"))), fixture); // früh registriert = ab Planstart
});

test("Plan richtet sich rückwärts nach dem Prüfungstag", () => {
  const e = "2026-12-20";
  const plan = buildPlan(cfg({ examDay: e }));
  const tail = plan.slice(-3);
  assert.deepEqual(tail.map((p) => p.day), [shiftDay(e, -2), shiftDay(e, -1), e]);
  assert.equal(tail[2].exam, true);
  const nd = newDays(plan);
  assert.equal(nd[nd.length - 1].day, shiftDay(e, -NEW_CUTOFF_DAYS));
  assert.equal(nd[0].day, "2026-12-07");
  assert.equal(nd.reduce((n, p) => n + p.newCards, 0), CARDS.length);
});

test("Später registriert: Start am Registrierungstag, mehr Karten pro Tag, alle Karten bleiben im Plan", () => {
  const early = newDays(buildPlan(DEFAULT_PLAN_CONFIG));
  const late = newDays(buildPlan(DEFAULT_PLAN_CONFIG, "2026-12-11"));
  assert.equal(late[0].day, "2026-12-11");
  assert.equal(late.length, 5); // 11. bis 15.
  assert.ok(late[0].newCards > early[0].newCards);
  assert.equal(late.reduce((n, p) => n + p.newCards, 0), CARDS.length);
});

test("Registrierung nach dem letzten Neu-Tag: ein Tag am Stichtag E-1, nichts geht verloren", () => {
  const plan = buildPlan(DEFAULT_PLAN_CONFIG, "2026-12-15");
  const nd = newDays(plan);
  assert.equal(nd.length, 1);
  assert.equal(nd[0].day, "2026-12-15");
  assert.equal(nd[0].newCards, CARDS.length);
});

test("Klausur-Fokus und Generalprobe liegen auf Neu-Karten-Tagen, kein Tag doppelt", () => {
  const days = PLAN.map((p) => p.day);
  assert.equal(new Set(days).size, days.length);
  const e = EXAM_DAY;
  const focus = PLAN.find((p) => p.day === shiftDay(e, -2))!;
  const rehearsal = PLAN.find((p) => p.day === shiftDay(e, -1))!;
  assert.equal(focus.cram, "exam");
  assert.equal(rehearsal.cram, "all");
  assert.ok(focus.newCards > 0 && rehearsal.newCards > 0);
  assert.equal(PLAN[PLAN.length - 1].day, e);
});

test("Wochenweise: Tagesgrenzen liegen an Stapelgrenzen", () => {
  const plan = newDays(buildPlan(cfg({ mode: "weekly" })));
  const ends = new Set(DECKS.map((d) => deckRange(d.id)!.to));
  for (const p of plan) assert.ok(ends.has(p.to), `${p.day} endet mitten im Stapel`);
  assert.equal(plan[0].from, 0);
  for (let i = 1; i < plan.length; i++) assert.equal(plan[i].from, plan[i - 1].to);
  assert.equal(plan[plan.length - 1].to, CARDS.length);
});

test("Eigener Plan: Lerntage und Karten pro Tag", () => {
  const monToFri = [1, 2, 3, 4, 5];
  const plan = newDays(buildPlan(cfg({ mode: "custom", startDay: "2026-12-07", examDay: "2026-12-30", studyDays: monToFri })));
  for (const p of plan) assert.ok(monToFri.includes(new Date(p.day + "T12:00:00").getDay()), p.day);
  const capped = newDays(buildPlan(cfg({ mode: "custom", startDay: "2026-12-07", examDay: "2026-12-30", cardsPerDay: 50 })));
  assert.equal(capped.length, Math.ceil(CARDS.length / 50));
  assert.ok(capped.every((p) => p.newCards <= 51));
  assert.equal(capped.reduce((n, p) => n + p.newCards, 0), CARDS.length);
});

test("applyPlanConfig setzt Plan und Prüfungstag, der Standard stellt alles zurück", () => {
  try {
    applyPlanConfig(cfg({ examDay: "2026-12-24" }));
    assert.equal(EXAM_DAY, "2026-12-24");
    assert.equal(plannedNewUntil("2026-12-23"), CARDS.length);
    assert.equal(daysUntilExam(new Date(2026, 11, 20, 12).getTime()), 4);
    assert.ok(newDaysFrom("2026-12-07") > 7);
  } finally {
    applyPlanConfig(DEFAULT_PLAN_CONFIG);
  }
  assert.equal(EXAM_DAY, "2026-12-16");
  assert.equal(newDaysFrom("2026-12-07"), 9);
});

test("normalizeConfig: Unbrauchbares fällt auf den Standard zurück", () => {
  assert.deepEqual(normalizeConfig(null), DEFAULT_PLAN_CONFIG);
  const c = normalizeConfig({ mode: "x", examDay: "morgen", startDay: 5, studyDays: [9, "a"], cardsPerDay: -3 });
  assert.deepEqual(c, DEFAULT_PLAN_CONFIG);
  assert.equal(normalizeConfig({ examDay: "2026-12-20", studyDays: [3, 1, 1] }).studyDays.join(), "1,3");
});

test("Eigener Plan: Stapel lassen sich auf Tage legen, Reihenfolge bleibt, alle Karten sind verteilt", async () => {
  const { buildPlan, normalizeConfig, DECKS, CARDS, DEFAULT_PLAN_CONFIG, effectiveDeckDays } = await import("./plan");
  const base = { ...DEFAULT_PLAN_CONFIG, mode: "custom" as const, examDay: "2026-12-16", startDay: "2026-12-07" };
  const auto = effectiveDeckDays(base);
  const dd = { ...auto, [DECKS[0].id]: "2026-12-10", [DECKS[1].id]: "2026-12-09" }; // gegen die Reihenfolge: wird geglättet
  const cfg = normalizeConfig({ ...base, deckDays: dd });
  const plan = buildPlan(cfg).filter((p) => p.newCards > 0);
  assert.equal(plan.reduce((n, p) => n + p.newCards, 0), CARDS.length);
  assert.ok(plan.every((p, i) => i === 0 || p.day > plan[i - 1].day && p.from === plan[i - 1].to));
});
