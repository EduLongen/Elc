import test from "node:test";
import assert from "node:assert/strict";
import { along, arrival, pullTo, riseFor, throwBall, touches } from "../assets/js/logic/aim.js";

const G = 22;
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} is not ${b}`);
const SPOTS = [[-20, -5, 14], [-8, -26, 14]]; // the slingshot on a wide and on a tall screen

test("the pull worked out for a point sends the ball through it", () => {
  for (const from of SPOTS) {
    const rise = riseFor(from, 11);
    for (const to of [[-16, 1, 0], [0, 6, 0], [17, 11, 0]]) {
      const pull = pullTo(from, to, rise, G);
      const velocity = throwBall(pull.right, pull.up, rise);
      along(from, velocity, G, pull.time).forEach((v, i) => near(v, to[i]));
    }
  }
});

test("pulling harder in the same direction lands higher on the wall", () => {
  const [from] = SPOTS;
  const rise = riseFor(from, 11);
  const { right, up } = pullTo(from, [2, 4, 0], rise, G);
  const height = (force) => {
    const velocity = throwBall(right * force, up * force, rise);
    return along(from, velocity, G, from[2] / -velocity[2])[1];
  };
  assert.ok(height(0.9) < 4 && height(1.1) > 4);
});

test("a good shot arrives at the wall, a short one at the ground, a feeble one nowhere", () => {
  const [from] = SPOTS;
  const rise = riseFor(from, 11);
  const { right, up, time } = pullTo(from, [2, 4, 0], rise, G);
  const shot = (force) => throwBall(right * force, up * force, rise);
  near(arrival(from, shot(1), G, 0.5, 0), time);

  const short = shot(0.8);
  const landed = along(from, short, G, arrival(from, short, G, 0.5, 0));
  near(landed[1], 0.5);
  assert.ok(landed[2] > 0);

  assert.equal(arrival(from, shot(0.2), G, 0.5, 0), Infinity);
});

test("a ball meets a wall when its edge gets there", () => {
  const right = { n: [-1, 0, 0], d: -10 };
  assert.equal(touches([0, 5, 20], [4, 9, -9], 22, right, 2), 2);
  assert.equal(touches([0, 5, 20], [-4, 9, -9], 22, right, 2), Infinity);
});

test("the fall counts when a wall leans", () => {
  const n = [-0.8, 0.6, 0];
  const from = [0, 5, 0];
  const velocity = [3, 6, 0];
  const t = touches(from, velocity, 22, { n, d: -8 }, 1);
  const [x, y] = along(from, velocity, 22, t);
  assert.ok(t > 0 && Math.abs(n[0] * x + n[1] * y + 8 - 1) < 1e-9);
});
