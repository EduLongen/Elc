import test from "node:test";
import assert from "node:assert/strict";
import { COLS, ENEMIES, FOUND, ROWS, START } from "../assets/js/demos/cottage.js";
import { inSight, route, visibleCells } from "../assets/js/logic/sight.js";

const cottage = (open) => ({ cols: COLS, rows: ROWS, walls: FOUND.map((w) => (w.door ? { ...w, open } : w)) });
const reaches = (map, goal) => {
  const end = route(map, START, goal).at(-1);
  return end?.x === goal.x && end?.y === goal.y;
};

test("with the doors shut nobody leaves the hall, and no enemy is in sight", () => {
  const map = cottage(false);
  for (let x = 0; x < COLS; x++) {
    for (let y = 0; y < ROWS; y++) {
      const inHall = x >= 1 && x < 5 && y >= 5 && y < 8;
      if (x !== START.x || y !== START.y) assert.equal(reaches(map, { x, y }), inHall, `${x},${y}`);
    }
  }
  assert.deepEqual(inSight(ENEMIES, visibleCells(map, START, Infinity)), []);
});

test("with the doors open every enemy can be reached", () => {
  for (const enemy of ENEMIES) assert.ok(reaches(cottage(true), enemy));
});

test("opening the door to the right shows the first enemy", () => {
  const map = cottage(false);
  map.walls.find((w) => w.door && w.x1 === w.x2 && w.x1 < 6).open = true;
  assert.deepEqual(inSight(ENEMIES, visibleCells(map, START, Infinity)), [ENEMIES[0]]);
});
