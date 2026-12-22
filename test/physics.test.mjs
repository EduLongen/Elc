import test from "node:test";
import assert from "node:assert/strict";
import { World } from "../assets/js/logic/physics.js";

const run = (world, seconds) => {
  for (let t = 0; t < seconds; t += 1 / 60) world.step(1 / 60);
};
const cube = (world, x, y, z, fixed = false) => world.addBox(x, y, z, 0.5, 0.5, 0.5, fixed);

test("a dropped cube lands on the ground and goes to sleep", () => {
  const world = new World(4);
  const a = cube(world, 0, 4, 0);
  run(world, 3);
  assert.ok(Math.abs(world.pos[a * 3 + 1] - 0.5) < 0.03, `y=${world.pos[a * 3 + 1]}`);
  assert.ok(world.quiet());
});

test("a cube dropped on its corner ends up flat", () => {
  const world = new World(4);
  const a = cube(world, 0, 3, 0);
  world.quat.set([0.36, 0.2, 0.1, 0.9].map((v, _, q) => v / Math.hypot(...q)), a * 4);
  run(world, 5);
  assert.ok(Math.abs(world.pos[a * 3 + 1] - 0.5) < 0.04, `y=${world.pos[a * 3 + 1]}`);
});

test("a stack stays up", () => {
  const world = new World(8);
  const ids = [0, 1, 2, 3].map((i) => cube(world, 0, 0.5 + i * 1.001, 0));
  run(world, 3);
  ids.forEach((id, i) => {
    assert.ok(Math.abs(world.pos[id * 3 + 1] - (0.5 + i)) < 0.08, `cube ${i} y=${world.pos[id * 3 + 1]}`);
    assert.ok(Math.abs(world.pos[id * 3]) < 0.08);
  });
});

test("fixed blocks hang in the air until released", () => {
  const world = new World(4);
  const a = cube(world, 0, 5, 0, true);
  run(world, 1);
  assert.equal(world.pos[a * 3 + 1], 5);
  world.release(a);
  run(world, 3);
  assert.ok(world.pos[a * 3 + 1] < 0.6);
});

test("a fast ball knocks a fixed block loose; a slow one does not", () => {
  const shoot = (speed) => {
    const world = new World(4);
    const hit = [];
    world.onHit = (id) => hit.push(id);
    const block = cube(world, 0, 5, 0, true);
    const ball = world.addBall(-3, 5, 0, 1, 8);
    world.vel[ball * 3] = speed;
    world.vel[ball * 3 + 1] = (22 * 1.5) / speed / 2;
    run(world, 0.6);
    return { hit, x: world.pos[block * 3] };
  };
  const fast = shoot(26);
  assert.equal(fast.hit.length, 1);
  assert.ok(fast.x > 1);
  assert.deepEqual(shoot(1.5).hit, []);
});

test("a heap of cubes settles without exploding or sinking", () => {
  const world = new World(80);
  for (let i = 0; i < 60; i++) {
    cube(world, (i % 4) * 0.9 - 1.5, 1 + Math.floor(i / 8) * 1.2, (Math.floor(i / 4) % 2) * 0.9);
  }
  run(world, 8);
  for (let i = 0; i < 60; i++) {
    assert.ok(world.pos[i * 3 + 1] > 0.35, `cube ${i} sank to ${world.pos[i * 3 + 1]}`);
    assert.ok(Math.hypot(world.pos[i * 3], world.pos[i * 3 + 2]) < 25, `cube ${i} flew off`);
  }
  assert.ok(world.quiet(), "still moving after 8 s");
});

const listen = (world) => {
  const taps = [];
  world.onTap = (body, speed, x) => taps.push({ body, speed, x });
  return taps;
};

test("a landing is reported once, with its speed and place, then its small bounce", () => {
  const world = new World(4);
  const taps = listen(world);
  const a = cube(world, 3, 4, 0);
  run(world, 3);
  assert.ok(taps.length >= 1 && taps.length <= 3, `${taps.length} taps`);
  assert.equal(taps[0].body, a);
  assert.ok(Math.abs(taps[0].speed - Math.sqrt(2 * 22 * 3.5)) < 0.8, `speed=${taps[0].speed}`);
  assert.ok(Math.abs(taps[0].x - 3) <= 0.6);
  assert.ok(taps.slice(1).every((t) => t.speed < taps[0].speed / 2));
});

test("blocks at rest are silent", () => {
  const world = new World(8);
  const taps = listen(world);
  for (let i = 0; i < 4; i++) cube(world, 0, 0.5 + i * 1.001, 0);
  run(world, 3);
  assert.deepEqual(taps, []);
});

test("two blocks that meet make one tap, not two", () => {
  const world = new World(4);
  cube(world, 0, 0.5, 0);
  cube(world, 0, 3, 0);
  const taps = listen(world);
  run(world, 0.45);
  assert.equal(taps.length, 1);
});

const backWall = { n: [0, 0, 1], d: -14 };

test("a ball bounces off a wall instead of leaving", () => {
  const world = new World(4);
  world.walls = [backWall];
  const ball = world.addBall(0, 12, 0, 0.65, 9);
  world.vel[ball * 3 + 2] = -45;
  let deepest = 0;
  let back = 0;
  for (let i = 0; i < 60; i++) {
    world.step(1 / 60);
    deepest = Math.min(deepest, world.pos[ball * 3 + 2]);
    back = Math.max(back, world.vel[ball * 3 + 2]);
  }
  assert.ok(deepest > -14, `went to ${deepest}`);
  assert.ok(back > 6 && back < 15, `came back at ${back}`);
});

test("a wall holds blocks in too, even when it is slanted", () => {
  const world = new World(4);
  const n = [-Math.cos(0.4), 0, -Math.sin(0.4)];
  world.walls = [{ n, d: -6 }];
  const a = cube(world, 0, 0.5, 0);
  world.vel[a * 3] = 30;
  run(world, 3);
  const gap = world.pos[a * 3] * n[0] + world.pos[a * 3 + 2] * n[2] + 6;
  assert.ok(gap > 0.4, `gap=${gap}`);
});

test("a rolling ball comes to rest", () => {
  const world = new World(4);
  const ball = world.addBall(0, 0.65, 0, 0.65, 9);
  world.vel[ball * 3] = 12;
  run(world, 6);
  assert.ok(world.quiet());
  assert.ok(world.pos[ball * 3] > 3 && world.pos[ball * 3] < 14, `rolled ${world.pos[ball * 3]}`);
});
