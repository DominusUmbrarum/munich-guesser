import assert from "node:assert/strict";
import { test } from "node:test";
import { checkLoginId, checkNewPassword, checkNewUsername, normalizeUsername } from "./validate";

test("Username: gültige und ungültige Werte", () => {
  assert.equal(checkNewUsername("jacqueline"), null);
  assert.equal(checkNewUsername("  Max.Muster_1 "), null);
  assert.ok(checkNewUsername("ab"));
  assert.ok(checkNewUsername("a".repeat(21)));
  assert.ok(checkNewUsername("max muster"));
  assert.ok(checkNewUsername("<script>alert(1)</script>"));
  assert.ok(checkNewUsername("max@evil.com"));
  assert.ok(checkNewUsername("-max"));
});

test("Username wird normalisiert", () => {
  assert.equal(normalizeUsername("  JaCqUeLiNe "), "jacqueline");
});

test("Passwort: Länge", () => {
  assert.ok(checkNewPassword("12345"));
  assert.equal(checkNewPassword("123456"), null);
  assert.equal(checkNewPassword("1234567"), null);
  assert.ok(checkNewPassword("x".repeat(73)));
});

test("Login-Kennung", () => {
  assert.ok(checkLoginId("jacqueline"));
  assert.ok(checkLoginId("max@example.com"));
  assert.ok(!checkLoginId(""));
  assert.ok(!checkLoginId("a".repeat(300)));
  assert.ok(!checkLoginId("x' or '1'='1"));
  assert.ok(!checkLoginId("a b@c"));
});
