import test from "node:test";
import assert from "node:assert/strict";
import { insert, build, inOrder, depth, path, balance, layout } from "../assets/js/logic/tree.js";

test("keys come back in order whatever order they went in", () => {
  assert.deepEqual(inOrder(build([5, 2, 8, 1, 9])), [1, 2, 5, 8, 9]);
});

test("inserting a seat twice changes nothing", () => {
  const t = build([5, 2]);
  assert.deepEqual(inOrder(insert(t, 5)), [2, 5]);
});

test("sorted input grows a chain, and balancing flattens it", () => {
  const chain = build([1, 2, 3, 4, 5, 6, 7]);
  assert.equal(depth(chain), 7);
  assert.equal(depth(balance(chain)), 3);
  assert.deepEqual(inOrder(balance(chain)), [1, 2, 3, 4, 5, 6, 7]);
});

test("path lists every seat checked on the way", () => {
  const chain = build([1, 2, 3]);
  assert.deepEqual(path(chain, 3), [1, 2, 3]);
  assert.deepEqual(path(balance(chain), 3), [2, 3]);
  assert.deepEqual(path(null, 3), []);
});

test("layout places nodes left to right by seat and down by depth", () => {
  const nodes = layout(build([2, 1, 3]));
  assert.deepEqual(nodes.map((n) => [n.key, n.col, n.row, n.parent]), [
    [1, 0, 1, 2],
    [2, 1, 0, null],
    [3, 2, 1, 2],
  ]);
});
