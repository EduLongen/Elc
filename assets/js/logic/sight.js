// What a token can see on a small grid. Walls are line segments in cell units.

// A cell counts as seen when any of these points inside it can be reached.
const SAMPLES = [[0.5, 0.5], [0.15, 0.15], [0.85, 0.15], [0.15, 0.85], [0.85, 0.85]];

const side = (ax, ay, bx, by, px, py) =>
  Math.sign((bx - ax) * (py - ay) - (by - ay) * (px - ax));

// Touching the end of a wall counts as hitting it, so corners do not leak.
const hits = (ax, ay, bx, by, w) =>
  side(w.x1, w.y1, w.x2, w.y2, ax, ay) !== side(w.x1, w.y1, w.x2, w.y2, bx, by) &&
  side(ax, ay, bx, by, w.x1, w.y1) * side(ax, ay, bx, by, w.x2, w.y2) <= 0;

const solid = (w) => !(w.door && w.open);
const opaque = (w) => solid(w) && !w.window;

const clear = (walls, ax, ay, bx, by) => !walls.some((w) => hits(ax, ay, bx, by, w));

/** Set of "x,y" keys for every cell the viewer can see. */
export function visibleCells(map, viewer, radius) {
  const seen = new Set();
  const walls = map.walls.filter(opaque);
  const ax = viewer.x + 0.5;
  const ay = viewer.y + 0.5;
  for (let y = 0; y < map.rows; y++) {
    for (let x = 0; x < map.cols; x++) {
      if (Math.hypot(x - viewer.x, y - viewer.y) > radius) continue;
      const here = x === viewer.x && y === viewer.y;
      if (here || SAMPLES.some(([sx, sy]) => clear(walls, ax, ay, x + sx, y + sy))) {
        seen.add(`${x},${y}`);
      }
    }
  }
  return seen;
}

/** One move. Returns the same position when something is in the way. */
export function step(map, from, dx, dy) {
  const to = { x: from.x + dx, y: from.y + dy };
  const inside = to.x >= 0 && to.y >= 0 && to.x < map.cols && to.y < map.rows;
  const taken = map.taken?.some((other) => other.x === to.x && other.y === to.y);
  if (!inside || taken || !clear(map.walls.filter(solid), from.x + 0.5, from.y + 0.5, to.x + 0.5, to.y + 0.5)) return from;
  return to;
}

/** The enemies a player is sent: only those standing in a cell they can see. */
export const inSight = (enemies, seen) => enemies.filter((e) => seen.has(`${e.x},${e.y}`));

/**
 * The shortest walk between two cells, without the first one. If the way is
 * shut it ends at the reachable cell nearest to the goal.
 */
export function route(map, from, to) {
  const key = (cell) => `${cell.x},${cell.y}`;
  const gap = (cell) => Math.hypot(cell.x - to.x, cell.y - to.y);
  const cameFrom = new Map([[key(from), null]]);
  const queue = [from];
  let nearest = from;
  for (const cell of queue) {
    if (gap(cell) < gap(nearest)) nearest = cell;
    if (gap(cell) === 0) break;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const next = step(map, cell, dx, dy);
      if (cameFrom.has(key(next))) continue;
      cameFrom.set(key(next), cell);
      queue.push(next);
    }
  }
  const cells = [];
  for (let cell = nearest; cell !== from; cell = cameFrom.get(key(cell))) cells.unshift(cell);
  return cells;
}

const SLIVER = 1e-4; // looks just past each side of a corner

/** How far a ray from the eye goes before it meets the wall. */
function reach(eye, dx, dy, w) {
  const wx = w.x2 - w.x1;
  const wy = w.y2 - w.y1;
  const cross = dx * wy - dy * wx;
  if (Math.abs(cross) < 1e-12) return Infinity;
  const along = ((w.x1 - eye.x) * wy - (w.y1 - eye.y) * wx) / cross;
  const across = ((w.x1 - eye.x) * dy - (w.y1 - eye.y) * dx) / cross;
  return along > 0 && across > -1e-9 && across < 1 + 1e-9 ? along : Infinity;
}

/** The exact shape of what can be seen from a point, as [x, y] corners. */
export function outline(map, eye) {
  const { cols, rows } = map;
  const walls = [
    ...map.walls.filter(opaque),
    { x1: 0, y1: 0, x2: cols, y2: 0 },
    { x1: cols, y1: 0, x2: cols, y2: rows },
    { x1: cols, y1: rows, x2: 0, y2: rows },
    { x1: 0, y1: rows, x2: 0, y2: 0 },
  ];
  return walls
    .flatMap((w) => [Math.atan2(w.y1 - eye.y, w.x1 - eye.x), Math.atan2(w.y2 - eye.y, w.x2 - eye.x)])
    .flatMap((angle) => [angle - SLIVER, angle, angle + SLIVER])
    .sort((a, b) => a - b)
    .map((angle) => {
      const dx = Math.cos(angle);
      const dy = Math.sin(angle);
      const far = Math.min(...walls.map((w) => reach(eye, dx, dy, w)));
      return [eye.x + dx * far, eye.y + dy * far];
    });
}
