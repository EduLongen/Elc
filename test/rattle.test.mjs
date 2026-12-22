import test from "node:test";
import assert from "node:assert/strict";
import { makeRattle } from "../assets/js/logic/rattle.js";

const tap = (speed, x = 0) => ({ speed, x, pitch: 1 });

test("a single landing plays at once", () => {
  const rattle = makeRattle();
  const played = rattle([tap(10, 4)], 1);
  assert.equal(played.x, 4);
  assert.ok(played.level > 0 && played.level <= 1);
});

test("silence in, silence out", () => {
  assert.equal(makeRattle()([], 1), null);
});

test("harder landings are louder", () => {
  const level = (speed) => makeRattle()([tap(speed)], 1).level;
  assert.ok(level(3) < level(8) && level(8) < level(16));
  assert.ok(level(200) <= 1);
});

test("of several landings together, the hardest is heard", () => {
  assert.equal(makeRattle()([tap(3, 1), tap(12, 2), tap(6, 3)], 1).x, 2);
});

test("a big collapse is a quick rattle, not a wall of noise", () => {
  const rattle = makeRattle();
  let count = 0;
  let last = 0;
  for (let frame = 0; frame < 120; frame++) {
    const played = rattle(Array.from({ length: 12 }, () => tap(14)), 1 + frame / 60);
    if (!played) continue;
    count++;
    last = played.level;
  }
  assert.ok(count >= 24 && count <= 64, `${count} clicks in 2 s`);
  assert.ok(last < 0.7 * makeRattle()([tap(14)], 1).level, "a crowd should be softer than one block");
});

test("after a pause it is back to full level", () => {
  const rattle = makeRattle();
  const first = rattle([tap(14)], 1).level;
  for (let frame = 1; frame < 60; frame++) rattle([tap(14)], 1 + frame / 60);
  assert.ok(rattle([tap(14)], 4).level > first * 0.98);
});
