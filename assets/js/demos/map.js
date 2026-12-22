// Map Master: a picture of a floor plan becomes a map, then walls and doors
// decide what a player sees. There is no server here, but the rule is the same:
// enemies out of sight are left out, not covered up.
import { inSight, outline, route, step, visibleCells } from "../logic/sight.js";
import { COLS, ENEMIES, FOUND, PLAN, ROWS, START } from "./cottage.js";
import { animation, calm, draw, fill, list, speaker } from "./tools.js";

const CELL = 40;
const SPEED = 9; // cells per second
const TRACE = 2000; // how long finding the walls is shown, in ms

export function startMap(figure, text) {
  const board = figure.querySelector(".map");
  const status = figure.querySelector("[role=status]");
  const begin = figure.querySelector(".pill");
  const views = figure.querySelector("fieldset");
  const speak = speaker(figure);
  const map = { cols: COLS, rows: ROWS, walls: FOUND.map((w) => ({ ...w })), taken: ENEMIES };
  const enemies = ENEMIES.map((enemy, i) => ({ ...enemy, name: text.enemies[i] }));
  let stage = "picture"; // then "finding", then "playing"
  let role = "player";
  let at = START; // the cell the player is in
  const eye = { x: at.x + 0.5, y: at.y + 0.5 }; // where the player is drawn
  let walk = []; // cells still to go

  // Drawing, from the floor up

  const box = { width: map.cols * CELL, height: map.rows * CELL };
  const svg = draw(board, "svg", { viewBox: `0 0 ${box.width} ${box.height}`, "aria-hidden": "true" });
  draw(svg, "path", { d: PLAN.floor, class: "floor" });
  let grid = "";
  for (let x = 1; x < map.cols; x++) grid += `M${x * CELL} 0V${box.height}`;
  for (let y = 1; y < map.rows; y++) grid += `M0 ${y * CELL}H${box.width}`;
  draw(svg, "path", { d: grid, class: "grid" });
  draw(svg, "path", { d: PLAN.furniture, class: "furniture" });
  const shade = draw(svg, "path", { class: "shade", "fill-rule": "evenodd" });
  draw(svg, "path", { d: PLAN.panes, class: "panes" });
  draw(svg, "path", { d: PLAN.walls, class: "wall", "stroke-width": PLAN.thick });
  const line = (w) => `M${w.x1 * CELL} ${w.y1 * CELL}L${w.x2 * CELL} ${w.y2 * CELL}`;
  const trace = draw(svg, "g", { class: "trace" });
  for (const w of FOUND) {
    // Left to right, the way the eye reads the picture.
    const delay = (Math.min(w.x1, w.x2) / COLS) * TRACE * 0.6;
    draw(trace, "path", { d: line(w), pathLength: 1, style: `transition-delay: ${delay.toFixed()}ms` });
  }
  const tokens = draw(svg, "g");

  const doors = map.walls.filter((w) => w.door);
  for (const each of doors) {
    // The gap in the wall is a little narrower than what was found. Each door
    // swings on its first corner, along the arc in the drawing.
    const upright = each.y2 - each.y1 > each.x2 - each.x1;
    const wide = (Math.hypot(each.x2 - each.x1, each.y2 - each.y1) - 0.24) * CELL;
    const [x, y] = upright ? [each.x1, each.y1 + 0.12] : [each.x1 + 0.12, each.y1];
    const spot = draw(svg, "g", { class: "door", transform: `translate(${x * CELL} ${y * CELL})` });
    const leaf = draw(spot, "g", { transform: `rotate(${upright ? 90 : 0})` });
    draw(leaf, "rect", { x: 0, y: -4, width: wide, height: 8, rx: 1.5 });
    draw(spot, "circle", { [upright ? "cy" : "cx"]: wide / 2, class: "tap" });
    each.show = () => spot.classList.toggle("open", each.open);
  }
  const player = draw(svg, "g", { class: "player" });
  draw(player, "circle", { r: 14 });
  draw(player, "circle", { class: "grab" });

  /** The nearest door within some cells of a point. */
  function doorNear({ x, y }, within) {
    const far = (w) => Math.hypot((w.x1 + w.x2) / 2 - x, (w.y1 + w.y2) / 2 - y);
    const [nearest] = doors.toSorted((a, b) => far(a) - far(b));
    return far(nearest) < within ? nearest : undefined;
  }

  function swing(each) {
    each.open = !each.open;
    each.show();
    walk.splice(1); // finish the step being taken, then stop
    look();
    say();
    speak(each.open ? text.opened : text.closed);
  }

  /** Redraws the dark around what can be seen from where the player is now. */
  function look() {
    const shape = outline(map, eye).map(([x, y]) => `${(x * CELL).toFixed(1)} ${(y * CELL).toFixed(1)}`);
    shade.setAttribute("d", `M0 0H${box.width}V${box.height}H0ZM${shape.join("L")}Z`);
    player.setAttribute("transform", `translate(${eye.x * CELL} ${eye.y * CELL})`);
  }

  const shown = new Map(); // name to its token on the page

  /** Shows the enemies this role is sent, and says how many. */
  function say() {
    const cells = visibleCells(map, at, Infinity);
    const sent = role === "gm" ? enemies : inSight(enemies, cells);
    for (const [name, token] of shown) {
      if (sent.some((enemy) => enemy.name === name)) continue;
      token.remove();
      shown.delete(name);
    }
    for (const enemy of sent) {
      if (!shown.has(enemy.name)) {
        const token = draw(tokens, "g", { transform: `translate(${(enemy.x + 0.5) * CELL} ${(enemy.y + 0.5) * CELL})` });
        draw(token, "circle", { r: 14 });
        draw(token, "text", { y: 5.5 }).textContent = enemy.name[0];
        shown.set(enemy.name, token);
      }
      shown.get(enemy.name).setAttribute("class", cells.has(`${enemy.x},${enemy.y}`) ? "enemy" : "enemy unseen-by-player");
    }
    const sentence = role === "gm" ? text.gm : sent.length ? text.some : text.none;
    const words = fill(sentence, { n: sent.length, all: enemies.length, names: list(sent.map((e) => e.name)) });
    if (status.textContent !== words) status.textContent = words;
  }

  // From picture to map

  function find() {
    stage = "finding";
    const count = (kind) => FOUND.filter((w) => w[kind]).length;
    status.textContent = fill(text.found, { doors: count("door"), windows: count("window") });
    board.classList.add("found");
    board.setAttribute("role", "application");
    board.setAttribute("aria-label", text.board);
    board.tabIndex = 0;
    if (document.activeElement === begin) board.focus({ preventScroll: true });
    begin.style.visibility = "hidden";
    setTimeout(play, TRACE);
  }

  function play() {
    stage = "playing";
    board.classList.add("play");
    begin.hidden = true;
    views.hidden = false;
    figure.querySelector(".help").textContent = text.help;
    look();
    say();
  }

  // Walking

  const go = animation((dt) => {
    let left = SPEED * dt;
    while (walk.length && left > 0) {
      const [next] = walk;
      const dx = next.x + 0.5 - eye.x;
      const dy = next.y + 0.5 - eye.y;
      const far = Math.hypot(dx, dy);
      const share = far > left ? left / far : 1;
      eye.x += dx * share;
      eye.y += dy * share;
      left -= far;
      if (share < 1) break;
      at = walk.shift();
      say();
    }
    look();
    return walk.length > 0;
  });

  function walkTo(cell) {
    walk.splice(1);
    walk.push(...route(map, walk[0] ?? at, cell));
    go();
  }

  /** Where on the map the pointer is, in cells. */
  function pointAt(event) {
    const r = svg.getBoundingClientRect();
    const unit = r.width / map.cols;
    return { x: (event.clientX - r.left) / unit, y: (event.clientY - r.top) / unit };
  }
  function cellAt(event) {
    const { x, y } = pointAt(event);
    const within = (v, max) => Math.min(max - 1, Math.max(0, Math.floor(v)));
    return { x: within(x, map.cols), y: within(y, map.rows) };
  }

  let dragged = false;
  svg.addEventListener("click", (event) => {
    if (stage === "picture") find();
    else if (stage === "finding") return;
    else if (dragged) dragged = false; // the end of a drag, not a click
    else {
      const chosen = doorNear(pointAt(event), matchMedia("(pointer: coarse)").matches ? 0.95 : 0.42);
      if (chosen) swing(chosen);
      else walkTo(cellAt(event));
    }
  });
  player.addEventListener("pointerdown", (event) => {
    if (event.button !== 0) return;
    dragged = false;
    player.setPointerCapture(event.pointerId);
    let goal = at;
    const drag = (moved) => {
      const cell = cellAt(moved);
      if (cell.x === goal.x && cell.y === goal.y) return;
      goal = cell;
      dragged = true;
      walkTo(cell);
    };
    player.addEventListener("pointermove", drag);
    player.addEventListener("lostpointercapture", () => player.removeEventListener("pointermove", drag), { once: true });
  });

  // Browsers ignore touch-action inside a drawing, so this keeps a finger that
  // drags the token from scrolling the page.
  player.addEventListener("touchmove", (event) => event.preventDefault(), { passive: false });

  board.addEventListener("keydown", (event) => {
    if (stage !== "playing") return;
    const way = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key];
    if (way) {
      event.preventDefault();
      const from = walk.at(-1) ?? at;
      const to = step(map, from, ...way);
      if (to === from) speak(text.blocked);
      else if (walk.length < 2) walk.push(to);
      go();
    } else if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      const beside = doorNear({ x: at.x + 0.5, y: at.y + 0.5 }, 0.6);
      if (beside) swing(beside);
      else speak(text.nodoor);
    }
  });

  begin.addEventListener("click", find);
  views.addEventListener("change", (event) => {
    role = event.target.value;
    board.classList.toggle("gm", role === "gm");
    say();
  });
}
