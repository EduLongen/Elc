// Turns words into a wall of blocks, and works out what falls when blocks go.

const LETTERS = {
  A: "0110 1001 1111 1001 1001",
  C: "0111 1000 1000 1000 0111",
  D: "1110 1001 1001 1001 1110",
  E: "1111 1000 1110 1000 1111",
  G: "0111 1000 1011 1001 0111",
  L: "1000 1000 1000 1000 1111",
  N: "1001 1101 1011 1001 1001",
  O: "0110 1001 1001 1001 0110",
  R: "1110 1001 1110 1010 1001",
  U: "1001 1001 1001 1001 1111",
};
const WIDTH = 4;
const HEIGHT = 5;
const SHELF = 0.4;
const OVERHANG = 5; // how many blocks can stick out past the last support

/** First word on top. Every word but the last stands on a shelf. */
export function buildWall(words) {
  const widths = words.map((w) => w.length * (WIDTH + 1) - 1);
  const cols = Math.max(...widths);
  const blocks = [];
  let row = 0;
  let floor = 0;

  for (let word = words.length - 1; word >= 0; word--) {
    const indent = Math.floor((cols - widths[word]) / 2);
    [...words[word]].forEach((char, letter) => {
      if (!LETTERS[char]) throw new Error(`No block letter for "${char}"`);
      LETTERS[char].split(" ").forEach((line, down) => {
        [...line].forEach((on, i) => {
          if (on !== "1") return;
          const up = HEIGHT - 1 - down;
          const col = indent + letter * (WIDTH + 1) + i;
          blocks.push({ col, row: row + up, y: floor + up + 0.5, h: 1, word, letter });
        });
      });
    });
    row += HEIGHT;
    floor += HEIGHT;
    if (word > 0) {
      for (let col = 0; col < cols; col++) {
        blocks.push({ col, row, y: floor + SHELF / 2, h: SHELF, shelf: true });
      }
      row += 1;
      floor += SHELF;
    }
  }
  for (const b of blocks) b.x = b.col - (cols - 1) / 2;
  return { blocks, cols, height: floor };
}

/**
 * Which standing blocks have lost their support. The ground is firm, and a
 * block is as firm as the one it stands on. Anything else hangs on by its
 * neighbours, one step weaker each time, and only so far.
 */
export function fallen(blocks, gone) {
  const index = new Map();
  blocks.forEach((b, i) => gone.has(i) || index.set(`${b.col},${b.row}`, i));

  const stretch = new Map(); // block -> distance from firm support
  let edge = [...index.values()].filter((i) => blocks[i].row === 0);
  edge.forEach((i) => stretch.set(i, 0));
  while (edge.length) {
    const next = [];
    for (const i of edge) {
      const { col, row } = blocks[i];
      for (let dx = -1; dx <= 1; dx++) {
        for (let dy = -1; dy <= 1; dy++) {
          const j = index.get(`${col + dx},${row + dy}`);
          if (j === undefined || j === i) continue;
          const reach = stretch.get(i) + (dx === 0 && dy === 1 ? 0 : 1);
          if (reach > OVERHANG || reach >= (stretch.get(j) ?? Infinity)) continue;
          stretch.set(j, reach);
          next.push(j);
        }
      }
    }
    edge = next;
  }
  return [...index.values()].filter((i) => !stretch.has(i));
}
