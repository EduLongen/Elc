// Reserva Cênica: sold seats kept in a binary tree. Sold in order they make one
// long branch, and finding the last seat means checking all of them.
import { balance, build, depth, insert, layout, path } from "../logic/tree.js";
import { animation, draw, fill } from "./tools.js";

const SEATS = 15;
const ROW = 5;
const SOLD = [1, 2, 3, 4, 5, 6, 7];
const RADIUS = 14;
const MOVE = 0.6; // seconds

export function startSeats(figure, text) {
  const rows = figure.querySelector(".seats");
  const status = figure.querySelector("[role=status]");
  const even = figure.querySelector(".balance");
  const svg = draw(figure.querySelector(".tree"), "svg", { "aria-hidden": "true" });
  const branches = draw(svg, "g");
  const circles = draw(svg, "g");
  let tree = build(SOLD);
  let wanted = 7;

  const buttons = Array.from({ length: SEATS }, (_, i) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "seat";
    button.textContent = i + 1;
    button.style.setProperty("--bend", Math.abs((i % ROW) - 2) ** 2);
    button.addEventListener("click", () => {
      tree = insert(tree, i + 1); // does nothing if it is already sold
      wanted = i + 1;
      render();
    });
    rows.append(button);
    return button;
  });

  // Every seat in the tree glides from where it was to where it belongs.

  const nodes = new Map(); // seat to {group, line, from, to, now}
  let time = MOVE;
  let size = { width: 0, height: 0 };

  function arrange() {
    const spots = layout(tree);
    const deepest = Math.max(...spots.map((s) => s.row));
    const edge = RADIUS + 3;
    const across = (size.width - 2 * edge) / Math.max(1, spots.length - 1);
    const down = Math.min(58, (size.height - 2 * edge) / Math.max(1, deepest));
    for (const { key, col, row, parent } of spots) {
      const to = { x: spots.length === 1 ? size.width / 2 : edge + col * across, y: edge + row * down };
      if (!nodes.has(key)) {
        const group = draw(circles, "g");
        draw(group, "circle", { r: RADIUS });
        draw(group, "text", { y: 4.5 }).textContent = key;
        nodes.set(key, { group, line: draw(branches, "line"), now: { ...(nodes.get(parent)?.now ?? to) } });
      }
      Object.assign(nodes.get(key), { parent, to });
    }
    for (const [key, node] of nodes) {
      if (spots.some((s) => s.key === key)) {
        node.from = { ...node.now };
        continue;
      }
      node.group.remove();
      node.line.remove();
      nodes.delete(key);
    }
    time = 0;
    glide();
  }

  const glide = animation((dt) => {
    time = Math.min(MOVE, time + dt);
    const share = 1 - (1 - time / MOVE) ** 3;
    for (const node of nodes.values()) {
      node.now.x = node.from.x + (node.to.x - node.from.x) * share;
      node.now.y = node.from.y + (node.to.y - node.from.y) * share;
      node.group.setAttribute("transform", `translate(${node.now.x} ${node.now.y})`);
    }
    for (const { line, now, parent } of nodes.values()) {
      const end = nodes.get(parent)?.now ?? now;
      for (const [name, value] of Object.entries({ x1: now.x, y1: now.y, x2: end.x, y2: end.y })) line.setAttribute(name, value);
    }
    return time < MOVE;
  });

  function render() {
    arrange();
    const checked = path(tree, wanted);
    for (const [key, { group, line }] of nodes) {
      const turn = checked.indexOf(key);
      const state = key === wanted ? "found" : turn >= 0 ? "checked" : "";
      for (const part of [group, line]) {
        part.setAttribute("class", state);
        part.style.setProperty("--turn", Math.max(0, turn));
      }
    }
    buttons.forEach((button, i) => {
      const sold = nodes.has(i + 1);
      button.classList.toggle("sold", sold);
      button.classList.toggle("found", i + 1 === wanted);
      button.setAttribute("aria-label", fill(sold ? text.sold : text.free, { seat: i + 1 }));
    });
    const best = path(balance(tree), wanted).length;
    // Not `disabled`: that would drop the keyboard focus the moment it is pressed.
    even.setAttribute("aria-disabled", depth(tree) === depth(balance(tree)));
    const words = fill(checked.length === 1 ? text.one : text.many, { seat: wanted, n: checked.length });
    status.textContent = checked.length > best ? `${words} ${fill(text.better, { best })}` : words;
  }

  even.addEventListener("click", () => {
    tree = balance(tree);
    render();
  });
  figure.querySelector(".again").addEventListener("click", () => {
    tree = build(SOLD);
    wanted = 7;
    render();
  });

  new ResizeObserver(([{ contentRect }]) => {
    size = { width: contentRect.width, height: contentRect.height };
    svg.setAttribute("viewBox", `0 0 ${size.width} ${size.height}`);
    render();
  }).observe(svg.parentElement);
}
