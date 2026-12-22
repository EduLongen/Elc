// Cali: events that repeat, a warning when two overlap, and single days taken
// out of a series.
import { SLOTS, WORKDAYS, clashesFor, goneIn, inWeek, repeat, sideBySide, skip } from "../logic/calendar.js";
import { draw, fill, list } from "./tools.js";

const FIRST_HOUR = 9;
const EVENTS = [
  { id: "call", day: 0, start: 2, length: 2, every: 0, skipped: [] },
  { id: "dentist", day: 2, start: 3, length: 2, every: 0, skipped: [] },
  { id: "guitar", day: 3, start: 12, length: 3, every: 7, skipped: [] },
];

const monday = Date.UTC(2024, 0, 1);
const weekdays = (style) => {
  const format = new Intl.DateTimeFormat(document.documentElement.lang, { weekday: style, timeZone: "UTC" });
  return Array.from({ length: WORKDAYS }, (_, i) => format.format(monday + i * 86400000).replace(".", ""));
};
const clock = (slot) => `${FIRST_HOUR + Math.floor(slot / 2)}:${slot % 2 ? "30" : "00"}`;

export function startWeek(figure, text) {
  const grid = figure.querySelector(".week-grid");
  const status = figure.querySelector("[role=status]");
  const often = figure.querySelector("select");
  const removeDay = figure.querySelector(".remove");
  const title = figure.querySelector(".chosen");
  const long = weekdays("long");
  let events = EVENTS;
  let week = 0;
  let chosen = { id: "call", offset: 0 }; // offset: days since the series began

  weekdays("short").forEach((name, i) => {
    const head = document.createElement("span");
    head.className = "day";
    head.textContent = name;
    head.style.setProperty("--day", i);
    grid.append(head);
  });
  for (let slot = 0; slot < SLOTS; slot += 2) {
    const hour = document.createElement("span");
    hour.className = "hour";
    hour.textContent = clock(slot);
    hour.style.setProperty("--start", slot);
    grid.append(hour);
  }

  const buttons = new Map(); // "id:offset" to its button, so focus survives a redraw
  const chosenEvent = () => events.find((e) => e.id === chosen.id);
  const change = (event) => {
    events = events.map((e) => (e.id === event.id ? event : e));
    render();
  };

  function makeButton({ id, start, length }, weekday, offset) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "event";
    const place = { "--day": weekday, "--start": start, "--length": length };
    for (const [key, value] of Object.entries(place)) button.style.setProperty(key, value);
    const mark = draw(button, "svg", { viewBox: "0 0 16 16", "aria-hidden": "true" });
    draw(mark, "path", { d: "M8 2.5l6.5 11h-13zM8 6.5v3.2M8 11.6v.1" });
    const name = document.createElement("span");
    name.textContent = text.events[id];
    button.append(name);
    grid.append(button);

    button.addEventListener("click", () => {
      chosen = { id, offset };
      render();
    });
    return button;
  }

  function render() {
    const shown = sideBySide(inWeek(events, week));
    // If the chosen day is not on show, choose the first one of the series that is.
    const offsets = shown.filter((o) => o.event.id === chosen.id).map((o) => o.day - o.event.day);
    if (offsets.length && !offsets.includes(chosen.offset)) chosen = { ...chosen, offset: offsets[0] };
    const kept = new Set();
    for (const { event, day, weekday, lane, lanes } of shown) {
      const offset = day - event.day;
      const key = `${event.id}:${offset}`;
      kept.add(key);
      if (!buttons.has(key)) buttons.set(key, makeButton(event, weekday, offset));
      const button = buttons.get(key);
      button.style.setProperty("--lane", lane);
      button.style.setProperty("--lanes", lanes);
      const clash = clashesFor(event, events, week).some((c) => c.day === day);
      const label = fill(text.event, {
        name: text.events[event.id],
        day: long[weekday],
        from: clock(event.start),
        to: clock(event.start + event.length),
      });
      button.setAttribute("aria-label", clash ? `${label}. ${text.overlaps}` : label);
      button.classList.toggle("clash", clash);
      button.classList.toggle("series", event.id === chosen.id);
      button.setAttribute("aria-pressed", event.id === chosen.id && offset === chosen.offset);
    }
    for (const [key, button] of buttons) {
      if (kept.has(key)) continue;
      button.remove();
      buttons.delete(key);
    }

    const event = chosenEvent();
    title.textContent = text.events[event.id];
    often.value = event.every;
    removeDay.hidden = !event.every || !offsets.length;
    removeDay.textContent = fill(text.remove, { day: long[(event.day + chosen.offset) % 7] });
    const clashes = clashesFor(event, events, week);
    const gone = goneIn(event, week);
    const series = gone.length ? text.except : text.series;
    const words = fill(clashes.length ? text.clash : event.every ? series : text.once, {
      name: text.events[event.id],
      other: list([...new Set(clashes.map((c) => text.events[c.other.id]))]),
      day: long[event.day % 7],
      often: text.often[event.every],
      days: list(clashes.length ? [...new Set(clashes.map((c) => long[c.day % 7]))] : gone.map((day) => long[day])),
    });
    if (status.textContent !== words) status.textContent = words;
  }

  often.addEventListener("change", () => {
    chosen = { ...chosen, offset: 0 };
    change(repeat(chosenEvent(), Number(often.value)));
  });
  removeDay.addEventListener("click", () => {
    const event = chosenEvent();
    change(skip(event, event.day + chosen.offset));
    if (removeDay.hidden) often.focus(); // that was the last one
  });
  figure.querySelector("fieldset").addEventListener("change", (event) => {
    week = Number(event.target.value);
    render();
  });
  figure.querySelector(".again").addEventListener("click", () => {
    events = EVENTS;
    chosen = { id: "call", offset: 0 };
    render();
  });
  render();
}
