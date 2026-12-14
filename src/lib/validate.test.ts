import assert from "node:assert/strict";
import { test } from "node:test";
import { checkEmail, isLegacyEmail, checkLoginId, checkNewPassword, checkNewUsername, cleanUsername, normalizeUsername } from "./validate";

test("Nutzername: gültige und ungültige Werte", () => {
  assert.equal(checkNewUsername("jacqueline"), null);
  assert.equal(checkNewUsername("  Max.Muster_1 "), null);
  assert.equal(checkNewUsername("Moritz"), null);
  assert.equal(checkNewUsername("abc"), null);
  assert.equal(checkNewUsername("a".repeat(20)), null);
  assert.ok(checkNewUsername("ab"));
  assert.ok(checkNewUsername("a".repeat(21)));
  assert.ok(checkNewUsername("max muster"));
  assert.ok(checkNewUsername("max-muster")); // Bindestrich ist bei neuen Namen nicht erlaubt
  assert.ok(checkNewUsername("<script>alert(1)</script>"));
  assert.ok(checkNewUsername("max@evil.com"));
  assert.ok(checkNewUsername("mäx"));
});

test("Nutzername wird normalisiert", () => {
  assert.equal(normalizeUsername("  JaCqUeLiNe "), "jacqueline");
  assert.equal(cleanUsername("  Moritz "), "Moritz");
});

test("E-Mail", () => {
  assert.equal(checkEmail("max@example.com"), null);
  assert.equal(checkEmail(" Max.Muster+tag@Uni-Muenchen.de "), null);
  assert.ok(checkEmail(""));
  assert.ok(checkEmail("max"));
  assert.ok(checkEmail("max@localhost"));
  assert.ok(checkEmail("a b@c.de"));
  assert.ok(checkEmail("max@users.muenchen-guessr.app"));
  assert.ok(checkEmail(`${"a".repeat(65)}@example.com`));
});

test("Passwort: mindestens 10 Zeichen", () => {
  assert.ok(checkNewPassword("123456789"));
  assert.ok(checkNewPassword("1234567890"), "nur Zahlen");
  assert.ok(checkNewPassword("abcdefghij"), "nur Buchstaben");
  assert.ok(checkNewPassword("aaaaaaaaa1"), "zu wenige verschiedene Zeichen");
  assert.ok(checkNewPassword("Passwort123"), "Allerweltspasswort");
  assert.ok(checkNewPassword("samuel-lernt-2026", ["samuel"]), "enthält Nutzername");
  assert.ok(checkNewPassword("Moritz.Sonne77", ["moritz@gmail.com"]), "enthält E-Mail");
  assert.equal(checkNewPassword("Elbe-Brücke 42"), null);
  assert.equal(checkNewPassword("kaffee7Tasse!"), null);
  assert.ok(checkNewPassword("x".repeat(73)));
});

test("Login-Kennung", () => {
  assert.ok(checkLoginId("jacqueline"));
  assert.ok(checkLoginId("Moritz"));
  assert.ok(checkLoginId("alt-name")); // alte München-Guessr-Namen
  assert.ok(checkLoginId("max@example.com"));
  assert.ok(!checkLoginId(""));
  assert.ok(!checkLoginId("a".repeat(300)));
  assert.ok(!checkLoginId("x' or '1'='1"));
  assert.ok(!checkLoginId("a b@c"));
});

test("Alte Fake-Adressen erkennen", () => {
  assert.ok(isLegacyEmail("jonah@users.muenchen-guessr.app"));
  assert.ok(isLegacyEmail("Jonah@USERS.muenchen-guessr.app"));
  assert.ok(!isLegacyEmail("jonah@gmail.com"));
  assert.ok(!isLegacyEmail(null));
});
