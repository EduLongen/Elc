import test from "node:test";
import assert from "node:assert/strict";
import { sharedHours, offsetOf } from "../assets/js/logic/overlap.js";

const toledo = -180;

test("shared hours between two nine-to-six days", () => {
  assert.equal(sharedHours(-180, toledo), 9);
  assert.equal(sharedHours(-300, toledo), 7);
  assert.equal(sharedHours(0, toledo), 6);
  assert.equal(sharedHours(60, toledo), 5);
  assert.equal(sharedHours(-480, toledo), 4);
  assert.equal(sharedHours(540, toledo), 0);
});

test("half-hour zones are not rounded away", () => {
  assert.equal(sharedHours(330, toledo), 0.5);
});

test("zones on the other side of the date line wrap around", () => {
  assert.equal(sharedHours(-660, toledo), 1);
  assert.equal(sharedHours(780, toledo), 1);
});

test("offsets come from the time zone, daylight saving included", () => {
  assert.equal(offsetOf("America/Sao_Paulo", new Date("2026-12-21T12:00:00Z")), -180);
  assert.equal(offsetOf("America/New_York", new Date("2026-12-21T12:00:00Z")), -300);
  assert.equal(offsetOf("America/New_York", new Date("2026-07-01T12:00:00Z")), -240);
  assert.equal(offsetOf("Asia/Kolkata", new Date("2026-07-01T12:00:00Z")), 330);
});
