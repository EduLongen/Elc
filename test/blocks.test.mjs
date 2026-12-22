import test from "node:test";
import assert from "node:assert/strict";
import { buildWall, fallen } from "../assets/js/logic/blocks.js";

const wall = buildWall(["EDUARDO", "LONGEN"]);
const at = (test) => wall.blocks.map((b, i) => [b, i]).filter(([b]) => test(b)).map(([, i]) => i);

test("two words become two rows of letters with a shelf between them", () => {
  assert.equal(wall.cols, 34);
  assert.equal(at((b) => b.shelf).length, 34);
  assert.deepEqual([...new Set(at((b) => b.word === 1).map((i) => wall.blocks[i].row))], [4, 3, 2, 1, 0]);
  assert.ok(at((b) => b.word === 0).every((i) => wall.blocks[i].row > 5));
});

test("blocks are centred and stand on the ground without overlapping", () => {
  const xs = wall.blocks.map((b) => b.x);
  assert.ok(Math.abs(Math.min(...xs) + Math.max(...xs)) < 1e-9);
  const lowest = Math.min(...wall.blocks.map((b) => b.y - b.h / 2));
  assert.ok(Math.abs(lowest) < 1e-9);
  const spots = new Set(wall.blocks.map((b) => `${b.x},${b.y}`));
  assert.equal(spots.size, wall.blocks.length);
});

test("an unknown letter is an error, not a gap", () => {
  assert.throws(() => buildWall(["E?"]), /\?/);
});

test("the untouched wall holds itself up", () => {
  assert.deepEqual(fallen(wall.blocks, new Set()), []);
});

test("knocking out the first lower letter drops the shelf end and what stands on it", () => {
  const gone = new Set(at((b) => b.word === 1 && b.letter === 0));
  const down = fallen(wall.blocks, gone).map((i) => wall.blocks[i]);
  assert.ok(down.some((b) => b.shelf));
  assert.ok(down.some((b) => b.word === 0 && b.letter === 0));
  assert.ok(!down.some((b) => b.word === 0 && b.letter === 6));
});

test("with every lower letter gone the whole upper word comes down", () => {
  const gone = new Set(at((b) => b.word === 1));
  assert.equal(fallen(wall.blocks, gone).length, wall.blocks.length - gone.size);
});
