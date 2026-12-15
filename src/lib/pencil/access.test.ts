import assert from "node:assert/strict";
import { test } from "node:test";
import { allowedPencilUser, mayOpenPencilTest } from "./access";

const ME = "3f2b8c1e-4d5a-4b6c-8d7e-9f0a1b2c3d4e";
const OTHER = "11111111-2222-4333-8444-555555555555";
const verifyAs = (id: string | null) => async () => id;

test("ohne Variable hat niemand Zugriff", async () => {
  assert.equal(allowedPencilUser(undefined), null);
  assert.equal(allowedPencilUser(""), null);
  assert.equal(allowedPencilUser("   "), null);
  assert.equal(await mayOpenPencilTest(undefined, "tok", verifyAs(ME)), false);
  assert.equal(await mayOpenPencilTest("", "tok", verifyAs(ME)), false);
});

test("kaputte Variable zählt wie fehlende", async () => {
  assert.equal(allowedPencilUser("meine-id"), null);
  assert.equal(allowedPencilUser("*"), null);
  assert.equal(await mayOpenPencilTest("*", "tok", verifyAs(ME)), false);
});

test("Variable mit Anführungszeichen, Leerzeichen und Großbuchstaben wird erkannt", () => {
  assert.equal(allowedPencilUser(` "${ME.toUpperCase()}" `), ME);
});

test("nicht eingeloggt (kein Token) → kein Zugriff, Supabase wird gar nicht gefragt", async () => {
  let asked = false;
  const ok = await mayOpenPencilTest(ME, undefined, async () => ((asked = true), ME));
  assert.equal(ok, false);
  assert.equal(asked, false);
});

test("ungültiges oder abgelaufenes Token → kein Zugriff", async () => {
  assert.equal(await mayOpenPencilTest(ME, "tok", verifyAs(null)), false);
});

test("anderer Account → kein Zugriff", async () => {
  assert.equal(await mayOpenPencilTest(ME, "tok", verifyAs(OTHER)), false);
});

test("eigener Account → Zugriff", async () => {
  assert.equal(await mayOpenPencilTest(ME, "tok", verifyAs(ME)), true);
  assert.equal(await mayOpenPencilTest(ME, "tok", verifyAs(ME.toUpperCase())), true);
});
