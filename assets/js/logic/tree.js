// A binary search tree of seat numbers. Every function returns a new tree.

const node = (key, left = null, right = null) => ({ key, left, right });

export function insert(tree, key) {
  if (!tree) return node(key);
  if (key < tree.key) return node(tree.key, insert(tree.left, key), tree.right);
  if (key > tree.key) return node(tree.key, tree.left, insert(tree.right, key));
  return tree;
}

export const build = (keys) => keys.reduce(insert, null);

export const inOrder = (tree) =>
  tree ? [...inOrder(tree.left), tree.key, ...inOrder(tree.right)] : [];

export const depth = (tree) =>
  tree ? 1 + Math.max(depth(tree.left), depth(tree.right)) : 0;

/** Seats compared, in order, while looking for one. */
export function path(tree, key) {
  const steps = [];
  for (let at = tree; at; at = key < at.key ? at.left : at.right) {
    steps.push(at.key);
    if (at.key === key) break;
  }
  return steps;
}

/** Same seats, rebuilt from the middle out so no branch is long. */
export function balance(tree) {
  const keys = inOrder(tree);
  const grow = (from, to) => {
    if (from > to) return null;
    const mid = (from + to) >> 1;
    return node(keys[mid], grow(from, mid - 1), grow(mid + 1, to));
  };
  return grow(0, keys.length - 1);
}

/** Position of each node: column by seat order, row by depth. */
export function layout(tree) {
  const nodes = [];
  const walk = (at, row, parent) => {
    if (!at) return;
    walk(at.left, row + 1, at.key);
    nodes.push({ key: at.key, col: nodes.length, row, parent });
    walk(at.right, row + 1, at.key);
  };
  walk(tree, 0, null);
  return nodes;
}
