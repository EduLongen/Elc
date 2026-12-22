import test from "node:test";
import assert from "node:assert/strict";
import { visibleCells, step, inSight, route, outline } from "../assets/js/logic/sight.js";

const open = { cols: 5, rows: 3, walls: [] };
const split = { cols: 5, rows: 3, walls: [{ x1: 2, y1: 0, x2: 2, y2: 3 }] };
const door = (isOpen) => ({
  cols: 5,
  rows: 3,
  walls: [
    { x1: 2, y1: 0, x2: 2, y2: 1 },
    { x1: 2, y1: 1, x2: 2, y2: 2, door: true, open: isOpen },
    { x1: 2, y1: 2, x2: 2, y2: 3 },
  ],
});

test("with no walls every cell in range is visible", () => {
  assert.equal(visibleCells(open, { x: 0, y: 1 }, 10).size, 15);
});

test("cells beyond the radius are not visible", () => {
  const seen = visibleCells(open, { x: 0, y: 1 }, 2);
  assert.ok(seen.has("2,1"));
  assert.ok(!seen.has("3,1"));
});

test("a wall hides everything behind it", () => {
  const seen = visibleCells(split, { x: 0, y: 1 }, 10);
  assert.deepEqual([...seen].filter((c) => Number(c.split(",")[0]) >= 2), []);
  assert.ok(seen.has("1,0"));
});

test("a closed door blocks sight and an open one lets it through", () => {
  assert.ok(!visibleCells(door(false), { x: 0, y: 1 }, 10).has("4,1"));
  assert.ok(visibleCells(door(true), { x: 0, y: 1 }, 10).has("4,1"));
});

test("sight does not leak through the corner where two walls meet", () => {
  const corner = {
    cols: 4,
    rows: 4,
    walls: [
      { x1: 2, y1: 0, x2: 2, y2: 2 },
      { x1: 0, y1: 2, x2: 2, y2: 2 },
    ],
  };
  assert.ok(!visibleCells(corner, { x: 1, y: 1 }, 10).has("2,2"));
});

test("a token stops at walls, closed doors and the map edge", () => {
  assert.deepEqual(step(split, { x: 1, y: 1 }, 1, 0), { x: 1, y: 1 });
  assert.deepEqual(step(door(false), { x: 1, y: 1 }, 1, 0), { x: 1, y: 1 });
  assert.deepEqual(step(door(true), { x: 1, y: 1 }, 1, 0), { x: 2, y: 1 });
  assert.deepEqual(step(open, { x: 0, y: 0 }, -1, 0), { x: 0, y: 0 });
  assert.deepEqual(step(open, { x: 0, y: 0 }, 1, 0), { x: 1, y: 0 });
});

test("a player is only sent enemies in sight", () => {
  const enemies = [{ x: 1, y: 0 }, { x: 4, y: 1 }];
  assert.deepEqual(inSight(enemies, visibleCells(split, { x: 0, y: 1 }, 10)), [{ x: 1, y: 0 }]);
});

test("a window lets sight through, but nobody", () => {
  const map = { cols: 5, rows: 3, walls: [{ x1: 2, y1: 0, x2: 2, y2: 3, window: true }] };
  assert.ok(visibleCells(map, { x: 0, y: 1 }, 10).has("4,1"));
  assert.ok(Math.abs(area(outline(map, { x: 0.5, y: 1.5 })) - 15) < 0.01);
  assert.deepEqual(step(map, { x: 1, y: 1 }, 1, 0), { x: 1, y: 1 });
});

test("a route goes round walls, one free step at a time", () => {
  const map = { cols: 3, rows: 2, walls: [{ x1: 1, y1: 0, x2: 1, y2: 1 }] };
  assert.deepEqual(route(map, { x: 0, y: 0 }, { x: 1, y: 0 }), [{ x: 0, y: 1 }, { x: 1, y: 1 }, { x: 1, y: 0 }]);
  assert.deepEqual(route(map, { x: 0, y: 0 }, { x: 0, y: 0 }), []);
});

test("when a closed door is in the way, the route ends as near as it can", () => {
  const cells = route(door(false), { x: 0, y: 1 }, { x: 4, y: 1 });
  assert.deepEqual(cells.at(-1), { x: 1, y: 1 });
  assert.deepEqual(route(door(true), { x: 0, y: 1 }, { x: 4, y: 1 }).at(-1), { x: 4, y: 1 });
});

const area = (points) =>
  Math.abs(points.reduce((sum, [x, y], i) => {
    const [nx, ny] = points[(i + 1) % points.length];
    return sum + x * ny - nx * y;
  }, 0)) / 2;

test("the outline of what is seen fills an empty map", () => {
  assert.ok(Math.abs(area(outline(open, { x: 2.5, y: 1.5 })) - 15) < 0.01);
});

test("the outline stops at walls and closed doors, and spills through open ones", () => {
  const eye = { x: 0.5, y: 1.5 };
  assert.ok(Math.abs(area(outline(split, eye)) - 6) < 0.01);
  assert.ok(Math.abs(area(outline(door(false), eye)) - 6) < 0.01);
  const through = outline(door(true), eye);
  assert.ok(Math.max(...through.map(([x]) => x)) > 4.99);
  assert.ok(area(through) > 7 && area(through) < 15);
});

test("nobody steps onto a square that is taken, and a route there ends beside it", () => {
  const map = { ...open, taken: [{ x: 3, y: 1 }] };
  assert.deepEqual(step(map, { x: 2, y: 1 }, 1, 0), { x: 2, y: 1 });
  const end = route(map, { x: 0, y: 1 }, { x: 3, y: 1 }).at(-1);
  assert.equal(Math.hypot(end.x - 3, end.y - 1), 1);
});
