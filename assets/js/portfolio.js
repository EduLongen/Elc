import { startCompare } from "./demos/compare.js";
import { startMap } from "./demos/map.js";
import { startSeats } from "./demos/seats.js";
import { startWeek } from "./demos/week.js";

const text = JSON.parse(document.getElementById("strings").textContent);

for (const [name, start] of Object.entries({ map: startMap, sides: startCompare, cali: startWeek, reserva: startSeats })) {
  const figure = document.getElementById(name);
  figure.hidden = false;
  start(figure, text[name]);
}
