import test from "node:test";
import assert from "node:assert/strict";
import { clashesFor, goneIn, inWeek, occursOn, repeat, sideBySide, skip } from "../assets/js/logic/calendar.js";

const standup = { id: "a", day: 0, start: 1, length: 1, every: 0, skipped: [] };
const review = { id: "b", day: 2, start: 1, length: 4, every: 0, skipped: [] };

test("an event that does not repeat happens once", () => {
  assert.ok(occursOn(standup, 0));
  assert.ok(!occursOn(standup, 1));
  assert.ok(!occursOn(standup, 7));
});

test("repeating follows the interval in days and never goes backwards", () => {
  const daily = { ...review, every: 2 };
  assert.ok(!occursOn(daily, 0));
  assert.ok(occursOn(daily, 2));
  assert.ok(!occursOn(daily, 3));
  assert.ok(occursOn(daily, 4));
  assert.ok(occursOn({ ...standup, every: 7 }, 14));
});

test("removing one occurrence leaves the rest of the series", () => {
  const series = skip({ ...standup, every: 1 }, 2);
  assert.ok(!occursOn(series, 2));
  assert.ok(occursOn(series, 1));
  assert.ok(occursOn(series, 3));
});

test("a week lists the working days, counting on from earlier weeks", () => {
  const series = { ...standup, every: 2 };
  assert.deepEqual(inWeek([series], 0).map((o) => o.weekday), [0, 2, 4]);
  assert.deepEqual(inWeek([series], 1).map((o) => o.weekday), [1, 3]);
});

test("changing how often it repeats brings removed dates back", () => {
  const series = repeat(skip({ ...standup, every: 1 }, 0), 0);
  assert.ok(occursOn(series, 0));
  assert.ok(!occursOn(series, 1));
});

test("the days taken out of a series are listed only for their own week", () => {
  const series = skip(skip({ ...standup, every: 1 }, 2), 8);
  assert.deepEqual(goneIn(series, 0), [2]);
  assert.deepEqual(goneIn(series, 1), [1]);
  assert.deepEqual(goneIn(series, 2), []);
});

const found = (event, events) => clashesFor(event, events, 0).map(({ other, day }) => [other.id, day]);

test("events that overlap clash on the days they share; touching ends do not", () => {
  const daily = { ...standup, every: 1 };
  assert.deepEqual(found(daily, [daily, review]), [["b", 2]]);
  assert.deepEqual(found(standup, [standup, review]), []);
  const before = { ...daily, start: 0, length: 1 };
  assert.deepEqual(found(before, [before, review]), []);
});

test("a removed occurrence no longer clashes", () => {
  const series = skip({ ...standup, every: 1 }, 2);
  assert.deepEqual(found(series, [series, review]), []);
});

test("overlapping events share a day side by side; others keep the full width", () => {
  const lanes = (events) => sideBySide(inWeek(events, 0)).map((o) => [o.event.id, o.lane, o.lanes]);
  const later = { ...standup, id: "c", start: 8 };
  assert.deepEqual(lanes([{ ...standup, day: 2 }, review, { ...later, day: 2 }]), [["a", 0, 2], ["b", 1, 2], ["c", 0, 1]]);
  assert.deepEqual(lanes([standup, review]), [["a", 0, 1], ["b", 0, 1]]);
});
